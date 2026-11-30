package cli

import (
	"context"
	"encoding/json"
	"flag"
	"fmt"
)

// removeSpec is one single-ref delete command: `ot frames rm <id> [--yes]` and
// its siblings. cmd names the flag set ("frames rm"), help the topic shown on a
// parse error, usage the line printed for a wrong argument count.
type removeSpec struct {
	cmd, help, usage string
	// flags adds flags after --yes/-y; find reads them through its closure.
	flags func(fs *flag.FlagSet)
	find  func(ctx context.Context, g *globalFlags, ref string) (*removal, error)
}

// removal is what find resolved: the row, where to DELETE it and how to ask.
type removal struct {
	c              *client
	id, name, path string
	prompt         string
	raw            json.RawMessage
	// verb is the status and output word, "deleted" when empty.
	verb string
	// after runs once the row is gone and printed.
	after func()
}

// removeCmd parses, resolves, confirms (off a terminal or with --json, a.parse
// already refused without --yes), deletes and prints one row.
func (a *App) removeCmd(ctx context.Context, g *globalFlags, args []string, sp removeSpec) error {
	fs := a.flagSet(sp.cmd, g)
	yes := fs.Bool("yes", false, "do not ask for confirmation")
	fs.BoolVar(yes, "y", false, "do not ask for confirmation")
	if sp.flags != nil {
		sp.flags(fs)
	}
	pos, err := a.parse(g, fs, sp.cmd, args)
	if err != nil {
		return a.helpOr(sp.help, err)
	}
	if len(pos) != 1 {
		return usageErr("usage: %s", sp.usage)
	}
	r, err := sp.find(ctx, g, pos[0])
	if err != nil {
		return err
	}
	verb := r.verb
	if verb == "" {
		verb = "deleted"
	}
	a.target(pos[0], r.id, r.name, verb)
	if !*yes && !a.dryRun() {
		ok, err := a.confirm(r.prompt)
		if err != nil {
			return err
		}
		if !ok {
			return usageErr("aborted")
		}
	}
	if err := r.c.delete(ctx, r.path); err != nil {
		return err
	}
	if g.json {
		return a.printJSON(r.raw)
	}
	fmt.Fprintf(a.Stdout, "%s  %s  %s\n", verb, shortID(r.id), r.name)
	if r.after != nil {
		r.after()
	}
	return nil
}
