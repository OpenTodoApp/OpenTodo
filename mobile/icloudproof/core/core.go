// Package core runs an OpenTodo server inside the iCloud proof app and turns its
// data into records that another device can merge.
//
// One record is one entity: every field with its value and its clock. Merging
// two records keeps the later clock per field (opensync.Wins), the rule the
// server applies to ops, so the order in which devices exchange records does not
// matter. The app's Swift side only moves records to and from iCloud.
package core

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/config"
	"github.com/OpenTodoApp/opentodo/internal/ids"
	"github.com/OpenTodoApp/opentodo/internal/store"
	opensync "github.com/OpenTodoApp/opentodo/internal/sync"
	"github.com/OpenTodoApp/opentodo/internal/tenant"
)

// UserID is the account on every device. Ops carry it as a value (completed_by)
// and some ids derive from it (daily notes), so all devices must agree on it. The
// data itself is apart per Apple Account: each has its own private database.
const UserID = "1c10d000-0000-4000-8000-000000000001"

// device names writes that arrive from iCloud when waking the web app.
const device = "icloud"

// maxRecord is what one record may hold: iCloud refuses a record over 1 MB.
const maxRecord = 900_000

// localOnly are entities this proof leaves on the device: an attachment's row
// without its file would show a broken file elsewhere.
var localOnly = map[string]bool{"attachment": true}

// Cell is one field's value with its clock.
type Cell struct {
	Value  json.RawMessage `json:"v"`
	TS     int64           `json:"t"`
	Device string          `json:"d"`
}

// Cells are an entity's fields.
type Cells map[string]Cell

// Record is an entity as it travels. System is iCloud's own bookkeeping of the
// record (its change tag), opaque here.
type Record struct {
	Name   string `json:"name"`
	Cells  Cells  `json:"cells"`
	System []byte `json:"system,omitempty"`
}

// Core is the running server and its record mirror.
type Core struct {
	t      *tenant.Tenant
	mirror *sql.DB
	addr   string

	mu     sync.Mutex // one exchange step at a time
	srvMu  sync.Mutex
	srv    *http.Server
	secret string
	log    *slog.Logger
	// refused counts ops the server did not take from another device, by reason.
	refused map[string]int
}

const mirrorSchema = `
CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS mirror(
	name    TEXT PRIMARY KEY,
	cells   TEXT NOT NULL,             -- the record as iCloud last had it
	system  BLOB,
	dirty   INTEGER NOT NULL DEFAULT 0, -- this device holds something newer
	pending INTEGER NOT NULL DEFAULT 0  -- not wholly applied here yet
);`

// Start opens the data in dir and serves the web app on 127.0.0.1:port.
func Start(ctx context.Context, dir string, port int, version string) (*Core, error) {
	base := "http://localhost:" + strconv.Itoa(port)
	for k, v := range map[string]string{
		"OPENTODO_DATA_DIR": filepath.Join(dir, "server"), "OPENTODO_BASE_URL": base,
		"OPENTODO_SETUP_CODE": "off", "OPENTODO_PUSH": "off",
	} {
		if err := os.Setenv(k, v); err != nil {
			return nil, err
		}
	}
	cfg, err := config.Load()
	if err != nil {
		return nil, err
	}
	log := slog.New(slog.NewTextHandler(os.Stderr, &slog.HandlerOptions{Level: slog.LevelWarn}))
	t, err := tenant.Open(ctx, cfg, tenant.Options{Version: version, Log: log})
	if err != nil {
		return nil, err
	}
	c := &Core{t: t, addr: "127.0.0.1:" + strconv.Itoa(port), log: log, refused: map[string]int{}}
	if err := c.open(ctx, dir); err != nil {
		return nil, errors.Join(err, c.Close())
	}
	return c, nil
}

func (c *Core) open(ctx context.Context, dir string) error {
	if err := c.ensureAccount(ctx); err != nil {
		return err
	}
	var err error
	if c.secret, _, err = c.t.Auth.CreateSession(ctx, UserID, "OpenTodo iCloud proof"); err != nil {
		return err
	}
	if c.mirror, err = store.OpenFile(filepath.Join(dir, "mirror.db")); err != nil {
		return err
	}
	if _, err := c.mirror.ExecContext(ctx, mirrorSchema); err != nil {
		return err
	}
	// Records a crash or an older version left half applied.
	if err := c.applyPending(ctx); err != nil {
		return err
	}
	return c.Listen()
}

func (c *Core) ensureAccount(ctx context.Context) error {
	if _, err := c.t.Auth.UserByID(ctx, UserID); err == nil {
		return nil
	}
	tx, err := c.t.DB.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	now := time.Now().UnixMilli()
	if _, err := tx.ExecContext(ctx, `INSERT INTO users(id,email,name,password_hash,role,created_at) VALUES(?,?,?,'','owner',?)`,
		UserID, "me@icloud-proof.invalid", "Me", now); err != nil {
		return err
	}
	if err := store.EnsureDefaultWorkspace(ctx, tx, UserID, now); err != nil {
		return err
	}
	return tx.Commit()
}

// Secret is the value of the session cookie that signs the web view in.
func (c *Core) Secret() string { return c.secret }

// Listen makes sure the server answers. iOS may take the listening socket away
// while the app is suspended, so the app calls this whenever it comes back.
func (c *Core) Listen() error {
	c.srvMu.Lock()
	defer c.srvMu.Unlock()
	if c.srv != nil {
		client := http.Client{Timeout: 2 * time.Second, Transport: &http.Transport{DisableKeepAlives: true}}
		if res, err := client.Get("http://" + c.addr + "/api/v1/health"); err == nil {
			_ = res.Body.Close()
			if res.StatusCode == http.StatusOK {
				return nil
			}
		}
		_ = c.srv.Close() // it no longer answers, so its socket is already gone
		c.srv = nil
	}
	ln, err := net.Listen("tcp", c.addr)
	if err != nil {
		return err
	}
	srv := &http.Server{Handler: c.t.Handler, ReadHeaderTimeout: 10 * time.Second}
	c.srv = srv
	go func() {
		if err := srv.Serve(ln); err != nil && !errors.Is(err, http.ErrServerClosed) {
			c.log.Error("server stopped", "err", err)
		}
	}()
	return nil
}

// Close stops the server and closes the data.
func (c *Core) Close() error {
	var errs []error
	c.srvMu.Lock()
	if c.srv != nil {
		errs = append(errs, c.srv.Close())
		c.srv = nil
	}
	c.srvMu.Unlock()
	if c.mirror != nil {
		errs = append(errs, c.mirror.Close())
	}
	return errors.Join(append(errs, c.t.Close())...)
}

func split(name string) (entity, id string, ok bool) {
	entity, id, ok = strings.Cut(name, ".")
	return entity, id, ok && entity != "" && id != ""
}

// local reads an entity's fields and clocks from the server's data.
func (c *Core) local(ctx context.Context, name string) (Cells, error) {
	entity, id, ok := split(name)
	if !ok {
		return nil, fmt.Errorf("bad record name %q", name)
	}
	rows, err := c.t.Reader.QueryContext(ctx, `SELECT field, value, ts, device FROM scope_fields WHERE entity = ? AND entity_id = ?`, entity, id)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := Cells{}
	for rows.Next() {
		var f, v string
		var x Cell
		if err := rows.Scan(&f, &v, &x.TS, &x.Device); err != nil {
			return nil, err
		}
		x.Value = json.RawMessage(v)
		out.add(f, x)
	}
	return out, rows.Err()
}

// add keeps the later of two values of a field and reports whether x was it.
func (c Cells) add(field string, x Cell) bool {
	if y, ok := c[field]; ok && !opensync.Wins(x.TS, x.Device, y.TS, y.Device) {
		return false
	}
	c[field] = x
	return true
}

// newer reports whether a holds a field that would win over b.
func newer(a, b Cells) bool {
	for f, x := range a {
		if y, ok := b[f]; !ok || opensync.Wins(x.TS, x.Device, y.TS, y.Device) {
			return true
		}
	}
	return false
}

func (c *Core) stored(ctx context.Context, name string) (Cells, []byte, error) {
	var raw string
	var system []byte
	err := c.mirror.QueryRowContext(ctx, `SELECT cells, system FROM mirror WHERE name = ?`, name).Scan(&raw, &system)
	if errors.Is(err, sql.ErrNoRows) {
		return Cells{}, nil, nil
	}
	if err != nil {
		return nil, nil, err
	}
	cells := Cells{}
	return cells, system, json.Unmarshal([]byte(raw), &cells)
}

func (c *Core) save(ctx context.Context, name string, cells Cells, system []byte, dirty, pending bool) error {
	raw, err := json.Marshal(cells)
	if err != nil {
		return err
	}
	_, err = c.mirror.ExecContext(ctx, `INSERT INTO mirror(name,cells,system,dirty,pending) VALUES(?,?,?,?,?)
		ON CONFLICT(name) DO UPDATE SET cells=excluded.cells, system=excluded.system, dirty=excluded.dirty, pending=excluded.pending`,
		name, string(raw), system, dirty, pending)
	return err
}

// Changed looks at what the server stored since the last call and returns every
// record this device has to send.
func (c *Core) Changed(ctx context.Context) ([]string, error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	var cursor int64
	var raw string
	if err := c.mirror.QueryRowContext(ctx, `SELECT value FROM meta WHERE key = 'cursor'`).Scan(&raw); err == nil {
		cursor, _ = strconv.ParseInt(raw, 10, 64)
	} else if !errors.Is(err, sql.ErrNoRows) {
		return nil, err
	}
	for {
		ops, next, more, err := c.t.Sync.Pull(ctx, UserID, cursor, "", opensync.MaxOpsPerRequest)
		if err != nil {
			return nil, err
		}
		seen := map[string]bool{}
		for _, o := range ops {
			name := o.Entity + "." + o.EntityID
			if localOnly[o.Entity] || seen[name] {
				continue
			}
			seen[name] = true
			if err := c.compare(ctx, name); err != nil {
				return nil, err
			}
		}
		// After the records are marked: a crash before this looks at them again.
		if next != cursor {
			if _, err := c.mirror.ExecContext(ctx, `INSERT INTO meta(key,value) VALUES('cursor',?)
				ON CONFLICT(key) DO UPDATE SET value=excluded.value`, strconv.FormatInt(next, 10)); err != nil {
				return nil, err
			}
		}
		cursor = next
		if !more {
			break
		}
	}
	return store.AppendRows(ctx, c.mirror, nil, store.ScanString, `SELECT name FROM mirror WHERE dirty = 1 ORDER BY name`)
}

// compare marks a record to send when this device holds something iCloud lacks.
func (c *Core) compare(ctx context.Context, name string) error {
	mine, err := c.local(ctx, name)
	if err != nil {
		return err
	}
	theirs, _, err := c.stored(ctx, name)
	if err != nil {
		return err
	}
	if !newer(mine, theirs) {
		_, err = c.mirror.ExecContext(ctx, `UPDATE mirror SET dirty = 0 WHERE name = ?`, name)
		return err
	}
	_, err = c.mirror.ExecContext(ctx, `INSERT INTO mirror(name,cells,dirty) VALUES(?,'{}',1) ON CONFLICT(name) DO UPDATE SET dirty = 1`, name)
	return err
}

// Outgoing is the record to send: what iCloud had, with this device's newer
// fields over it. Fields this version does not know stay as they were.
func (c *Core) Outgoing(ctx context.Context, name string) (*Record, error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	mine, err := c.local(ctx, name)
	if err != nil {
		return nil, err
	}
	cells, system, err := c.stored(ctx, name)
	if err != nil {
		return nil, err
	}
	for f, x := range mine {
		cells.add(f, x)
	}
	size := 0
	for f, x := range cells {
		size += len(f) + len(x.Value) + len(x.Device) + 40
	}
	if size > maxRecord {
		return nil, fmt.Errorf("record %s is too large for iCloud (%d bytes)", name, size)
	}
	return &Record{Name: name, Cells: cells, System: system}, nil
}

// Sent records what iCloud accepted. An edit made while it was on its way keeps
// the record marked.
func (c *Core) Sent(ctx context.Context, r Record) error {
	c.mu.Lock()
	defer c.mu.Unlock()
	cells, _, err := c.stored(ctx, r.Name)
	if err != nil {
		return err
	}
	for f, x := range r.Cells {
		cells.add(f, x)
	}
	var pending bool
	if err := c.mirror.QueryRowContext(ctx, `SELECT pending FROM mirror WHERE name = ?`, r.Name).Scan(&pending); err != nil && !errors.Is(err, sql.ErrNoRows) {
		return err
	}
	if err := c.save(ctx, r.Name, cells, r.System, false, pending); err != nil {
		return err
	}
	return c.compare(ctx, r.Name)
}

// Forget drops iCloud's bookkeeping, so every record is sent again as a new one:
// after iCloud lost its copy, or for a different Apple Account.
func (c *Core) Forget(ctx context.Context) error {
	c.mu.Lock()
	defer c.mu.Unlock()
	_, err := c.mirror.ExecContext(ctx, `UPDATE mirror SET system = NULL, dirty = 1`)
	return err
}

// ForgetOne is Forget for one record that iCloud no longer has.
func (c *Core) ForgetOne(ctx context.Context, name string) error {
	c.mu.Lock()
	defer c.mu.Unlock()
	_, err := c.mirror.ExecContext(ctx, `UPDATE mirror SET system = NULL, dirty = 1 WHERE name = ?`, name)
	return err
}

// Merge takes records from iCloud into this device's data. They are stored
// before they are applied, so a crash in between loses nothing.
func (c *Core) Merge(ctx context.Context, records []Record) error {
	c.mu.Lock()
	defer c.mu.Unlock()
	names := make([]string, 0, len(records))
	for _, r := range records {
		entity, _, ok := split(r.Name)
		if !ok || localOnly[entity] {
			continue
		}
		cells, _, err := c.stored(ctx, r.Name)
		if err != nil {
			return err
		}
		for f, x := range r.Cells {
			cells.add(f, x)
		}
		if err := c.save(ctx, r.Name, cells, r.System, false, true); err != nil {
			return err
		}
		names = append(names, r.Name)
	}
	return c.apply(ctx, names)
}

func (c *Core) applyPending(ctx context.Context) error {
	names, err := store.AppendRows(ctx, c.mirror, nil, store.ScanString, `SELECT name FROM mirror WHERE pending = 1`)
	if err != nil || len(names) == 0 {
		return err
	}
	return c.apply(ctx, names)
}

// apply writes the mirrored fields that win over this device's as ops, whole
// entities per batch, because the server places an entity by the batch that
// first carries it.
func (c *Core) apply(ctx context.Context, names []string) error {
	var batch []change
	size := 0
	for _, name := range names {
		ch, err := c.incoming(ctx, name)
		if err != nil {
			return err
		}
		if size+len(ch.ops) > opensync.MaxOpsPerRequest {
			if err := c.flush(ctx, batch); err != nil {
				return err
			}
			batch, size = nil, 0
		}
		batch = append(batch, ch)
		size += len(ch.ops)
	}
	return c.flush(ctx, batch)
}

// change is one record's ops to apply here.
type change struct {
	name string
	ops  []opensync.Op
	// unknown: it also holds something only a newer version understands, which
	// stays in the mirror and is tried again at the next start.
	unknown bool
}

func (c *Core) incoming(ctx context.Context, name string) (change, error) {
	ch := change{name: name}
	entity, id, _ := split(name)
	theirs, _, err := c.stored(ctx, name)
	if err != nil {
		return ch, err
	}
	mine, err := c.local(ctx, name)
	if err != nil {
		return ch, err
	}
	for f, x := range theirs {
		if y, ok := mine[f]; ok && !opensync.Wins(x.TS, x.Device, y.TS, y.Device) {
			continue
		}
		o := opensync.Op{ID: ids.NameID("icloud-op", name+"\x00"+f+"\x00"+strconv.FormatInt(x.TS, 10)+"\x00"+x.Device),
			Entity: entity, EntityID: id, Field: f, Value: x.Value, TS: x.TS, Device: x.Device}
		if opensync.Validate(o) != nil {
			ch.unknown = true
			continue
		}
		ch.ops = append(ch.ops, o)
	}
	return ch, nil
}

// flush applies a batch. When the server refuses it whole, each record is tried
// alone, so one bad record never holds back the others.
func (c *Core) flush(ctx context.Context, batch []change) error {
	var ops []opensync.Op
	for _, ch := range batch {
		ops = append(ops, ch.ops...)
	}
	if len(ops) > 0 {
		res, err := c.t.Sync.Apply(ctx, UserID, ops)
		if err != nil {
			if len(batch) == 1 {
				// Kept in the mirror, still pending.
				c.refused["error"]++
				c.log.Error("record not applied", "record", batch[0].name, "err", err)
				return nil
			}
			for _, ch := range batch {
				if err := c.flush(ctx, []change{ch}); err != nil {
					return err
				}
			}
			return nil
		}
		for _, x := range res.Rejected {
			c.refused[x.Reason]++
		}
		if res.Applied > 0 {
			c.t.Sync.NotifyApplied(res, device)
		}
	}
	for _, ch := range batch {
		if _, err := c.mirror.ExecContext(ctx, `UPDATE mirror SET pending = ? WHERE name = ?`, ch.unknown, ch.name); err != nil {
			return err
		}
		if err := c.compare(ctx, ch.name); err != nil {
			return err
		}
	}
	return nil
}

// Status is what the proof's own screen shows.
type Status struct {
	Records int            `json:"records"`
	Waiting int            `json:"waiting"` // to send
	Unknown int            `json:"unknown"` // from a newer version, kept but not shown
	Refused map[string]int `json:"refused"`
	// Print is the same on two devices exactly when their data is.
	Print string `json:"print"`
}

// Status counts the records and fingerprints this device's own data.
func (c *Core) Status(ctx context.Context) (Status, error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	s := Status{Refused: c.refused}
	if err := c.mirror.QueryRowContext(ctx, `SELECT COUNT(*), COALESCE(SUM(dirty),0), COALESCE(SUM(pending),0) FROM mirror`).Scan(&s.Records, &s.Waiting, &s.Unknown); err != nil {
		return s, err
	}
	rows, err := c.t.Reader.QueryContext(ctx, `SELECT entity, entity_id, field, value, ts, device FROM scope_fields`)
	if err != nil {
		return s, err
	}
	defer rows.Close()
	var lines []string
	for rows.Next() {
		var e, id, f, v, d string
		var ts int64
		if err := rows.Scan(&e, &id, &f, &v, &ts, &d); err != nil {
			return s, err
		}
		if !localOnly[e] {
			lines = append(lines, strings.Join([]string{e, id, f, v, strconv.FormatInt(ts, 10), d}, "\x00"))
		}
	}
	if err := rows.Err(); err != nil {
		return s, err
	}
	sort.Strings(lines)
	h := sha256.New()
	for _, l := range lines {
		h.Write([]byte(l + "\n"))
	}
	s.Print = hex.EncodeToString(h.Sum(nil))[:8]
	return s, nil
}
