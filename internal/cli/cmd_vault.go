package cli

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"io/fs"
	"os"
	"os/signal"
	"path/filepath"
	"strings"
	"syscall"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/e2ee/crypt"
	"github.com/OpenTodoApp/opentodo/internal/ids"
	"github.com/OpenTodoApp/opentodo/internal/vault"
)

// The Markdown vault (OpenSpec change markdown-vault): a folder of project
// files kept in two-way sync with the account. The vault is a sync device with
// its own state in <dir>/.opentodo/, so it is the one command group that keeps
// data on this machine (cli-client "Online-only client"). It exchanges over
// POST /api/v1/sync with its own transport: the global --read-only means "pull
// and write the files, push nothing", and --dry-run plans without writing.

// VaultPlaintextNotice is printed once by `ot vault init` for an encrypted
// account (design D10).
const VaultPlaintextNotice = "This account uses end-to-end encryption: the vault folder holds your tasks in plain text on this machine. Run `ot encryption lock` to remove the key when you stop syncing."

// TaskNotesHint is printed by `ot vault init` inside an Obsidian vault with
// TaskNotes installed (OpenSpec change vault-tasknotes).
const TaskNotesHint = "This folder is inside an Obsidian vault with TaskNotes. To sync your task notes too, run `ot vault tasknotes <folder>` with the folder TaskNotes keeps them in."

// Timings of `ot vault watch` (design D9); tests shorten them.
var (
	watchPoll     = 2 * time.Second
	watchStable   = time.Second
	watchFallback = 30 * time.Second
	watchMaxWait  = time.Minute
	// watchQuietSB is how long a SilverBullet vault's files must hold still
	// before watch reads them: SilverBullet saves while the person types
	// (vault-silverbullet).
	watchQuietSB = 10 * time.Second
)

func cmdVault(a *App, ctx context.Context, g *globalFlags, args []string) error {
	if len(args) == 0 {
		return usageErr("usage: ot vault init|sync|status|watch|tasknotes|notes")
	}
	switch args[0] {
	case "init":
		return vaultInit(a, ctx, g, args[1:])
	case "sync":
		return vaultSync(a, ctx, g, args[1:])
	case "status":
		return vaultStatus(a, ctx, g, args[1:])
	case "watch":
		return vaultWatch(a, ctx, g, args[1:])
	case "notes":
		return vaultNotes(a, ctx, g, args[1:])
	case "tasknotes":
		return vaultTaskNotes(a, ctx, g, args[1:])
	}
	return usageErr("unknown vault command %q (expected init, sync, status, watch, tasknotes or notes)", args[0])
}

// vaultParse parses a vault command's arguments without the shared write
// gate (see the file comment), returning the folder.
func (a *App) vaultParse(g *globalFlags, set *flag.FlagSet, name string, args []string, required bool) (string, error) {
	pos, err := parseArgs(set, name, args)
	if err != nil {
		return "", err
	}
	if envTrue(a.Getenv("OPENTODO_READ_ONLY")) {
		g.readOnly = true
	}
	switch {
	case len(pos) > 1:
		return "", usageErr("usage: ot %s [<dir>]", name)
	case len(pos) == 0 && required:
		return "", usageErr("usage: ot %s <dir>", name)
	case len(pos) == 0:
		return ".", nil
	}
	return pos[0], nil
}

// vaultSession is what a vault sync needs from the server: the transport,
// the user and, for an encrypted account, the key.
type vaultSession struct {
	opts   vault.Options
	target target
	locked bool
}

// keyCrypter opens and seals content values with the account key.
type keyCrypter struct{ key []byte }

func (k keyCrypter) Open(entity, id, field, value string) (string, error) {
	return crypt.Open(k.key, entity, id, field, value)
}

func (k keyCrypter) Seal(entity, id, field, plaintext string, ts int64) (string, error) {
	return crypt.SealFor(k.key, ts, entity, id, field, plaintext)
}

// vaultConnect checks the token's scope and the encryption state before any
// sync request: a read or agent token exits 5 insufficient_scope, a locked or
// stale key exits 5 encryption_enabled.
func (a *App) vaultConnect(ctx context.Context, g *globalFlags, dir string) (*vaultSession, error) {
	c, t, err := a.connect(g)
	if err != nil {
		return nil, err
	}
	u, cred, err := c.meAuth(ctx)
	if err != nil {
		return nil, err
	}
	if cred.Scope == "read" || cred.Scope == "agent" {
		return nil, &exitError{code: ExitNotPermitted, jsonCode: "insufficient_scope",
			msg: fmt.Sprintf("the vault needs a full token; this one has scope %s. Nothing was sent.", cred.Scope)}
	}
	state, _, key, _, err := a.keyState(ctx, c, t.Profile)
	if err != nil {
		return nil, err
	}
	s := &vaultSession{target: t}
	switch state {
	case "locked", "stale":
		return nil, &exitError{code: ExitNotPermitted, jsonCode: "encryption_enabled",
			msg: "this account uses end-to-end encryption; run `ot encryption unlock` to store the account key on this machine, then sync the vault again"}
	case "unlocked":
		s.opts.Crypter = keyCrypter{key: key}
		s.locked = true
	}
	s.opts.Dir = dir
	s.opts.Transport = &vault.HTTPTransport{URL: t.URL, Token: t.Token}
	s.opts.UserID = u.ID
	s.opts.ReadOnly = g.readOnly
	s.opts.DryRun = g.dryRun
	return s, nil
}

// vaultOwner is this machine's installation as a vault owner (OpenSpec change
// obsidian-vault-sync, design D4): a random id kept in the profile directory,
// next to config.json, and the host name. nil when the profile directory is
// unknown, which skips the ownership check.
func (a *App) vaultOwner() *vault.Owner {
	if a.ConfigPath == "" {
		return nil
	}
	p := filepath.Join(filepath.Dir(a.ConfigPath), "vault-install")
	id := ""
	if b, err := os.ReadFile(p); err == nil {
		id = strings.TrimSpace(string(b))
	}
	if id == "" {
		id = ids.Hex(12)
		if err := os.MkdirAll(filepath.Dir(p), 0o700); err != nil {
			return nil
		}
		if err := os.WriteFile(p, []byte(id+"\n"), 0o600); err != nil {
			return nil
		}
	}
	return &vault.Owner{Kind: "cli", Install: id, Label: a.Hostname}
}

// takeOverHelp describes --take-over on vault sync and watch.
const takeOverHelp = "sync a folder another device owns from this machine: a new vault device, and a first sync that keeps the server's values and lists differing lines in conflict files"

// vaultErr maps the vault's errors to exit codes.
func vaultErr(dir string, err error) error {
	var le *vault.LimitError
	var ue *vault.UnreachableError
	var he *vault.HTTPError
	var se *vault.SettingsError
	var oe *vault.OwnedError
	var te *vault.TrashError
	switch {
	case err == nil:
		return nil
	case errors.As(err, &te):
		return &exitError{code: ExitUsage, jsonCode: "vault_trash", msg: te.Error() + ". Run `ot vault sync --allow-trash " + dir + "` to go ahead"}
	case errors.As(err, &oe):
		return &exitError{code: ExitUsage, jsonCode: "vault_owned", msg: oe.Error() + ". Nothing was sent. Run `ot vault sync --take-over " + dir + "` to sync it on this machine instead"}
	case errors.As(err, &le):
		return &exitError{code: ExitUsage, jsonCode: "vault_limit", msg: le.Msg + "; nothing was written or sent"}
	case errors.As(err, &se):
		return &exitError{code: ExitUsage, jsonCode: "tasknotes_settings", msg: se.Error() + "; nothing was written or sent"}
	case vault.IsNoFolder(err):
		return &exitError{code: ExitUsage, jsonCode: "tasknotes_folder", msg: err.Error() + "; nothing was written or sent"}
	case errors.Is(err, vault.ErrNewerState):
		return usageErr("%s: %v", dir, err)
	case errors.Is(err, vault.ErrNotVault):
		return usageErr("%s is not a vault; run `ot vault init %s` first", dir, dir)
	case errors.As(err, &ue):
		return &exitError{code: ExitUnreachable, msg: fmt.Sprintf("cannot reach %s: %v\nCheck that the server is running and that the URL is right. No file was changed.", ue.URL, ue.Err)}
	case errors.As(err, &he):
		code := ExitServer
		switch {
		case he.Status == 401:
			code = ExitAuth
		case he.Status == 403 || notPermittedCodes[he.Code]:
			code = ExitNotPermitted
		}
		return &exitError{code: code, jsonCode: he.Code, msg: he.Error()}
	}
	if ee, ok := errors.AsType[*exitError](err); ok {
		return ee
	}
	return serverErr("%v", err)
}

func vaultInit(a *App, ctx context.Context, g *globalFlags, args []string) error {
	set := a.flagSet("vault init", g)
	adopt := set.Bool("adopt", false, "make the Markdown files already in the folder projects")
	whole := set.Bool("whole", false, "sync a whole Obsidian vault: its folders become projects, task lines stay in their notes and only task lines change; with --format silverbullet, the lines tagged #ot on any page of a SilverBullet space")
	formatName := set.String("format", "obsidian", "how the files are written: obsidian or silverbullet")
	tag := set.String("tag", "", "in a SilverBullet space (--whole --format silverbullet), the tag that makes a line a task (default ot)")
	dir, err := a.vaultParse(g, set, "vault init", args, true)
	if err != nil {
		return a.helpOr("vault", err)
	}
	format, err := vault.ParseFormat(*formatName)
	if err != nil {
		return usageErr("%v", err)
	}
	space := *whole && format == vault.FormatSilverBullet
	spaceTag := strings.ToLower(strings.TrimPrefix(strings.TrimSpace(*tag), "#"))
	switch {
	case *tag != "" && !space:
		return usageErr("--tag works with --whole --format silverbullet only; nothing was changed")
	case *tag != "" && !vault.ValidTag(spaceTag):
		return usageErr("--tag %q is not a tag SilverBullet reads; nothing was changed", *tag)
	case space && spaceTag == "":
		spaceTag = vault.DefaultSpaceTag
	}
	switch err := vault.CheckInit(dir, *adopt || *whole); {
	case errors.Is(err, vault.ErrAlreadyVault):
		return usageErr("%s is already a vault (it holds %s); nothing was changed", dir, vault.StateDir)
	case errors.Is(err, vault.ErrHasNotes):
		return usageErr("%s holds Markdown files; use a new or empty folder, or --adopt to make those files projects", dir)
	case err != nil:
		return err
	}
	s, err := a.vaultConnect(ctx, g, dir)
	if err != nil {
		return err
	}
	_, statErr := os.Stat(dir)
	if !g.dryRun {
		if err := os.MkdirAll(dir, 0o700); err != nil {
			return usageErr("create %s: %v", dir, err)
		}
	}
	s.opts.State = vault.NewState(s.target.Profile, s.target.URL)
	// A new vault writes the standalone notes too (OpenSpec change vault-notes);
	// a whole vault leaves the notes to the person (obsidian-whole-vault).
	s.opts.State.Notes = !*whole
	s.opts.State.Whole = *whole
	s.opts.State.Format = format
	if space {
		s.opts.State.Tag = spaceTag
	}
	s.opts.Owner = a.vaultOwner()
	rep, err := vault.Sync(ctx, s.opts)
	if err != nil {
		if errors.Is(statErr, fs.ErrNotExist) {
			_ = os.Remove(dir)
		}
		return vaultErr(dir, err)
	}
	if s.locked && !g.json {
		fmt.Fprintln(a.Stderr, VaultPlaintextNotice)
	}
	if !g.json && format == vault.FormatObsidian && vault.HasTaskNotes(dir) {
		fmt.Fprintln(a.Stderr, TaskNotesHint)
	}
	if g.json {
		return a.printJSON(rep)
	}
	a.printVaultReport(rep)
	if !g.dryRun {
		notes := 0
		if rep.Notes != nil {
			notes = rep.Notes.Notes
		}
		if space {
			fmt.Fprintf(a.Stdout, "%s is a SilverBullet space: %d lines tagged #%s are tasks.\n", dir, rep.Tasks, spaceTag)
		} else if *whole {
			fmt.Fprintf(a.Stdout, "%s is a whole vault: %d folders are projects and %d tasks have a line.\n", dir, rep.Projects, rep.Tasks)
		} else {
			fmt.Fprintf(a.Stdout, "%s is a vault: %d projects, %d tasks and %d notes written.\n", dir, rep.Projects, rep.Tasks, notes)
		}
	}
	return nil
}

// syncVault runs one sync of an existing vault with its profile. A folder
// another installation owns is refused before any request unless takeOver.
func (a *App) syncVault(ctx context.Context, g *globalFlags, dir string, takeOver bool, settled func() bool, allowTrash ...bool) (*vault.Report, *vaultSession, error) {
	st, err := vault.LoadState(dir)
	if err != nil {
		return nil, nil, vaultErr(dir, err)
	}
	owner := a.vaultOwner()
	if err := st.CheckOwner(owner, time.Now()); err != nil && !takeOver {
		return nil, nil, vaultErr(dir, err)
	}
	if g.profile == "" {
		g.profile = st.Profile
	}
	s, err := a.vaultConnect(ctx, g, dir)
	if err != nil {
		return nil, nil, err
	}
	if strings.TrimRight(s.target.URL, "/") != strings.TrimRight(st.Server, "/") {
		return nil, nil, usageErr("%s is a vault of %s, not %s; use --profile to pick its profile", dir, st.Server, s.target.URL)
	}
	s.opts.Owner, s.opts.TakeOver, s.opts.Settled = owner, takeOver, settled
	s.opts.AllowTrash = len(allowTrash) > 0 && allowTrash[0]
	rep, err := vault.Sync(ctx, s.opts)
	return rep, s, vaultErr(dir, err)
}

func vaultSync(a *App, ctx context.Context, g *globalFlags, args []string) error {
	set := a.flagSet("vault sync", g)
	takeOver := set.Bool("take-over", false, takeOverHelp)
	allowTrash := set.Bool("allow-trash", false, "in a whole vault, trash or take out more than 20 tasks' lines in one sync")
	dir, err := a.vaultParse(g, set, "vault sync", args, false)
	if err != nil {
		return a.helpOr("vault", err)
	}
	rep, _, err := a.syncVault(ctx, g, dir, *takeOver, nil, *allowTrash)
	if err != nil {
		return err
	}
	if g.json {
		return a.printJSON(rep)
	}
	a.printVaultReport(rep)
	return nil
}

// printVaultReport prints one line per event, warnings on stderr, and for a
// dry run the planned ops and files.
func (a *App) printVaultReport(rep *vault.Report) {
	for _, e := range rep.Events {
		fmt.Fprintln(a.Stdout, e.Text)
	}
	for _, w := range rep.Warnings {
		fmt.Fprintln(a.Stderr, "ot: "+w)
	}
	for _, op := range rep.Planned {
		fmt.Fprintf(a.Stdout, "would send %s %s %s = %s\n", op.Entity, op.EntityID, op.Field, string(op.Value))
	}
	for _, f := range rep.Files {
		fmt.Fprintf(a.Stdout, "would write %s\n", f)
	}
	if n := rep.Notes; n != nil && n.Created+n.Changed+n.Trashed > 0 {
		fmt.Fprintf(a.Stdout, "Notes: %d created, %d changed, %d trashed.\n", n.Created, n.Changed, n.Trashed)
	}
	if len(rep.Events) == 0 && len(rep.Planned) == 0 && len(rep.Files) == 0 {
		fmt.Fprintln(a.Stdout, "The vault is up to date.")
	}
}

func vaultStatus(a *App, _ context.Context, g *globalFlags, args []string) error {
	set := a.flagSet("vault status", g)
	dir, err := a.vaultParse(g, set, "vault status", args, false)
	if err != nil {
		return a.helpOr("vault", err)
	}
	st, err := vault.ReadStatus(dir)
	if err != nil {
		return vaultErr(dir, err)
	}
	if g.json {
		return a.printJSON(st)
	}
	fmt.Fprintf(a.Stdout, "Vault of %s (profile %s), device %s\n", st.Server, st.Profile, st.Device)
	for _, p := range st.Changed {
		fmt.Fprintf(a.Stdout, "changed  %s\n", p)
	}
	for _, p := range st.Missing {
		fmt.Fprintf(a.Stdout, "missing  %s\n", p)
	}
	for _, p := range st.Conflicts {
		fmt.Fprintf(a.Stdout, "conflict %s\n", p)
	}
	if len(st.Changed)+len(st.Missing)+len(st.Conflicts) == 0 {
		fmt.Fprintln(a.Stdout, "Nothing changed since the last sync.")
	}
	return nil
}

// snapshot is the modification time and size of every vault file and of
// every note of a linked TaskNotes folder.
func snapshot(dir string) map[string]string {
	out := map[string]string{}
	walkSnapshot(dir, out)
	if st, err := vault.LoadState(dir); err == nil && st.TaskNotes != nil {
		walkSnapshot(st.TaskNotes.Dir(dir), out)
	}
	return out
}

func walkSnapshot(dir string, out map[string]string) {
	_ = filepath.WalkDir(dir, func(p string, d fs.DirEntry, err error) error {
		if err != nil {
			return nil
		}
		if d.IsDir() && p != dir && strings.HasPrefix(d.Name(), ".") {
			return filepath.SkipDir
		}
		if d.IsDir() || !strings.HasSuffix(p, ".md") || strings.HasSuffix(p, ".conflict.md") {
			return nil
		}
		if fi, err := d.Info(); err == nil {
			out[p] = fmt.Sprintf("%d/%d", fi.ModTime().UnixNano(), fi.Size())
		}
		return nil
	})
}

func sameSnapshot(a, b map[string]string) bool {
	if len(a) != len(b) {
		return false
	}
	for k, v := range a {
		if b[k] != v {
			return false
		}
	}
	return true
}

func vaultWatch(a *App, ctx context.Context, g *globalFlags, args []string) error {
	set := a.flagSet("vault watch", g)
	takeOver := set.Bool("take-over", false, takeOverHelp)
	quiet := set.Duration("quiet", 0, "read a changed file only once it has not been saved for this long (default 1s, 10s in a SilverBullet vault)")
	dir, err := a.vaultParse(g, set, "vault watch", args, false)
	if err != nil {
		return a.helpOr("vault", err)
	}
	if *quiet < 0 || *quiet > 10*time.Minute {
		return usageErr("--quiet takes a duration from 0s to 10m")
	}
	ctx, stop := signal.NotifyContext(ctx, os.Interrupt, syscall.SIGTERM)
	defer stop()
	st, err := vault.LoadState(dir)
	if err != nil {
		return vaultErr(dir, err)
	}
	wake := make(chan struct{}, 1)
	streamUp := make(chan bool, 4)
	if g.profile == "" {
		g.profile = st.Profile
	}
	_, t, err := a.connect(g)
	if err != nil {
		return err
	}
	tr := &vault.HTTPTransport{URL: t.URL, Token: t.Token}
	go func() {
		backoff := time.Second
		for ctx.Err() == nil {
			streamUp <- true
			_ = tr.Events(ctx, st.Device, wake)
			streamUp <- false
			select {
			case <-ctx.Done():
				return
			case <-time.After(backoff):
			}
			if backoff < watchMaxWait {
				backoff *= 2
			}
		}
	}()
	if *quiet == 0 {
		*quiet = watchStable
		if st.Format == vault.FormatSilverBullet {
			*quiet = watchQuietSB
		}
	}
	return a.watchLoop(ctx, g, dir, *takeOver, *quiet, wake, streamUp)
}

// watchLoop syncs once, then on a wake from the live channel, on a changed
// file stable for quiet, and every watchFallback while the channel is
// down; a failed sync is printed and retried with a growing wait. takeOver
// applies to the first sync; a folder another installation owns (or takes
// over while this runs) stops the loop with vault_owned.
func (a *App) watchLoop(ctx context.Context, g *globalFlags, dir string, takeOver bool, quiet time.Duration, wake <-chan struct{}, streamUp <-chan bool) error {
	up := false
	fail := 0
	var owned error
	var retryAt time.Time
	last := map[string]string{}
	run := func() {
		// Taken before the sync: a save that lands while it runs must still look
		// new afterwards. The sync's own writes cost one more sync, which writes nothing.
		before := snapshot(dir)
		// A save that starts while the sync reads (its empty first step) must not
		// become ops: the push waits for the folder to still hold what it held here.
		rep, _, err := a.syncVault(ctx, g, dir, takeOver, func() bool { return sameSnapshot(before, snapshot(dir)) })
		if ctx.Err() != nil {
			return
		}
		if err != nil {
			var ee *exitError
			if errors.As(err, &ee) && ee.jsonCode == "vault_owned" {
				owned = err
				return
			}
			if errors.As(err, &ee) && ee.code == ExitNotPermitted {
				fmt.Fprintln(a.Stderr, "ot: "+ee.msg)
			} else {
				fmt.Fprintln(a.Stderr, "ot: sync failed: "+err.Error())
			}
			fail++
			wait := min(watchPoll<<min(fail, 5), watchMaxWait)
			retryAt = time.Now().Add(wait)
			fmt.Fprintf(a.Stderr, "ot: retrying in %s\n", wait.Round(time.Second))
			return
		}
		fail, retryAt, takeOver = 0, time.Time{}, false
		last = before
		if g.json {
			_ = a.printJSON(rep)
		} else if len(rep.Events) > 0 || len(rep.Warnings) > 0 {
			a.printVaultReport(rep)
		}
	}
	// Editors save in steps (an empty file first, then its text): settled
	// waits quiet and reports whether the files held still meanwhile.
	settled := func(cur map[string]string) bool {
		select {
		case <-ctx.Done():
			return false
		case <-time.After(quiet):
		}
		return sameSnapshot(cur, snapshot(dir))
	}
	// pending is a wake put off because a file was being saved; the next
	// tick syncs it.
	pending := false
	run()
	tick := time.NewTicker(watchPoll)
	defer tick.Stop()
	lastFull := time.Now()
	for {
		if owned != nil {
			return owned
		}
		select {
		case <-ctx.Done():
			return nil
		case u := <-streamUp:
			up = u
		case <-wake:
			if !retryAt.IsZero() {
				continue
			}
			// A wake never reads a file half saved: with files changed since
			// the last sync it waits for them to hold still, like a change the
			// poll finds. Reading the empty first step of a save trashed the
			// file's tasks and wrote over the save (TestVaultWatchHalfSavedFile).
			if cur := snapshot(dir); !sameSnapshot(cur, last) && !settled(cur) {
				pending = true
				continue
			}
			run()
			pending, lastFull = false, time.Now()
		case <-tick.C:
			now := time.Now()
			if !retryAt.IsZero() {
				if now.After(retryAt) {
					run()
					lastFull = now
				}
				continue
			}
			cur := snapshot(dir)
			if !sameSnapshot(cur, last) {
				if settled(cur) {
					run()
					pending, lastFull = false, now
				}
				continue
			}
			if pending || !up && now.Sub(lastFull) >= watchFallback {
				run()
				pending, lastFull = false, now
			}
		}
	}
}

// vaultTaskNotes links or unlinks a TaskNotes folder (OpenSpec change
// vault-tasknotes, design D1). Linking only writes the vault's state; the next
// sync reads the notes. It needs a full token, like every vault command that
// leads to writes.
func vaultTaskNotes(a *App, ctx context.Context, g *globalFlags, args []string) error {
	set := a.flagSet("vault tasknotes", g)
	vdir := set.String("vault", ".", "the vault folder")
	off := set.Bool("off", false, "unlink the TaskNotes folder")
	inside := set.Bool("inside", false, "accept a folder inside the vault folder")
	pos, err := parseArgs(set, "vault tasknotes", args)
	if err != nil {
		return a.helpOr("vault", err)
	}
	if *off && len(pos) > 0 || !*off && len(pos) != 1 {
		return a.helpOr("vault", usageErr("usage: ot vault tasknotes <folder> [--vault <dir>] [--inside], or ot vault tasknotes --off"))
	}
	st, err := vault.LoadState(*vdir)
	if err != nil {
		return vaultErr(*vdir, err)
	}
	if st.Whole {
		return usageErr("%s is a whole vault, which syncs task lines in place; TaskNotes folders sync with a vault made by `ot vault init`. Nothing was changed", *vdir)
	}
	if !*off {
		if fi, err := os.Stat(pos[0]); err != nil || !fi.IsDir() {
			return usageErr("%s is not a folder; nothing was changed", pos[0])
		}
	}
	if g.profile == "" {
		g.profile = st.Profile
	}
	c, _, err := a.connect(g)
	if err != nil {
		return err
	}
	_, cred, err := c.meAuth(ctx)
	if err != nil {
		return err
	}
	if cred.Scope == "read" || cred.Scope == "agent" {
		return &exitError{code: ExitNotPermitted, jsonCode: "insufficient_scope",
			msg: fmt.Sprintf("the vault needs a full token; this one has scope %s. Nothing was changed.", cred.Scope)}
	}
	if g.dryRun {
		if g.json {
			return a.printJSON(map[string]any{"vault": *vdir, "folder": strings.Join(pos, ""), "linked": !*off})
		}
		fmt.Fprintln(a.Stdout, "Dry run: nothing was changed.")
		return nil
	}
	if *off {
		was, err := vault.UnlinkTaskNotes(*vdir)
		if err != nil {
			return vaultErr(*vdir, err)
		}
		if g.json {
			return a.printJSON(map[string]any{"vault": *vdir, "folder": "", "linked": false})
		}
		if was {
			fmt.Fprintln(a.Stdout, "The TaskNotes folder is unlinked. The notes keep their opentodo-id and their tasks stay in the account.")
		} else {
			fmt.Fprintln(a.Stdout, "No TaskNotes folder was linked.")
		}
		return nil
	}
	stored, err := vault.LinkTaskNotes(*vdir, pos[0], *inside)
	switch {
	case errors.Is(err, vault.ErrNotFolder):
		return usageErr("%s is not a folder; nothing was changed", pos[0])
	case errors.Is(err, vault.ErrTaskNotesFormat):
		return usageErr("%v; nothing was changed", err)
	case errors.Is(err, vault.ErrIsVault):
		return usageErr("%s is the vault folder itself; link the folder TaskNotes keeps its task notes in", pos[0])
	case errors.Is(err, vault.ErrInsideVault):
		return usageErr("%s is inside the vault folder. Older ot versions would read its notes as project files; use a folder next to the vault, or --inside when every machine syncing this vault runs this ot", pos[0])
	case err != nil:
		return vaultErr(*vdir, err)
	}
	if g.json {
		return a.printJSON(map[string]any{"vault": *vdir, "folder": stored, "linked": true})
	}
	fmt.Fprintf(a.Stdout, "Linked the TaskNotes folder %s. Run `ot vault sync` to sync its task notes.\n", stored)
	if vault.FindTNSettings(pos[0]) == "" {
		fmt.Fprintf(a.Stderr, "ot: no TaskNotes settings (.obsidian/plugins/tasknotes/data.json) were found above %s; TaskNotes' default field names will be used\n", pos[0])
	}
	return nil
}

// vaultNotes turns a vault's standalone notes on or off (OpenSpec change
// vault-notes, design D5). It works offline and only writes the vault's state;
// the next sync applies it.
func vaultNotes(a *App, _ context.Context, g *globalFlags, args []string) error {
	set := a.flagSet("vault notes", g)
	vdir := set.String("vault", ".", "the vault folder")
	pos, err := parseArgs(set, "vault notes", args)
	if err != nil {
		return a.helpOr("vault", err)
	}
	if len(pos) != 1 || pos[0] != "on" && pos[0] != "off" {
		return a.helpOr("vault", usageErr("usage: ot vault notes on|off [--vault <dir>]"))
	}
	on := pos[0] == "on"
	if st, err := vault.LoadState(*vdir); err == nil && st.Whole && on {
		return usageErr("%s is a whole vault: your notes are already its files. Nothing was changed", *vdir)
	}
	if g.dryRun {
		if _, err := vault.LoadState(*vdir); err != nil {
			return vaultErr(*vdir, err)
		}
		if g.json {
			return a.printJSON(map[string]any{"vault": *vdir, "notes": on})
		}
		fmt.Fprintln(a.Stdout, "Dry run: nothing was changed.")
		return nil
	}
	changed, err := vault.SetNotes(*vdir, on)
	if err != nil {
		return vaultErr(*vdir, err)
	}
	if g.json {
		return a.printJSON(map[string]any{"vault": *vdir, "notes": on})
	}
	switch {
	case !changed && on:
		fmt.Fprintln(a.Stdout, "Notes are already on.")
	case !changed:
		fmt.Fprintln(a.Stdout, "Notes are already off.")
	case on:
		fmt.Fprintf(a.Stdout, "Notes are on. The next `ot vault sync` writes every note to %s.\n", vault.NotesDir+"/")
	default:
		fmt.Fprintf(a.Stdout, "Notes are off. The files in %s stay; the next syncs leave them alone.\n", vault.NotesDir+"/")
	}
	return nil
}
