package store

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"io/fs"
	"log/slog"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/textutil"
)

// Upgrade copies (OpenSpec change upgrade-safety). Before the first pending
// migration the database is copied beside itself, because there are no
// down-migrations: the copy is the way back to the version that wrote it.

// UpgradeLockFile lets one process at a time copy and migrate a data directory.
const UpgradeLockFile = "opentodo-upgrade.lock"

const (
	upgradeCopyPrefix  = DBFile + ".pre-upgrade-"
	upgradeCopyPartial = upgradeCopyPrefix + "partial"
	upgradeCopyLayout  = "20060102-150405"
	// upgradeCopyMargin stays free after the copy, for the migrations themselves.
	upgradeCopyMargin = 16 << 20
	// upgradeCopySchemas is how many schema versions keep their newest copy.
	upgradeCopySchemas = 2
	// upgradeLockWait bounds the wait for another process that is migrating.
	upgradeLockWait = 10 * time.Minute
)

var upgradeCopyRE = regexp.MustCompile(`^opentodo\.db\.pre-upgrade-(\d{1,9})-(\d{8}-\d{6})$`)

// ErrNewerDatabase is returned when a newer version of OpenTodo already
// migrated the database: running on it could damage data this binary does not know.
var ErrNewerDatabase = errors.New("this database was already upgraded by a newer version of OpenTodo")

// ErrUpgradeCopy is returned when the copy before an upgrade could not be
// made. Nothing was migrated.
var ErrUpgradeCopy = errors.New("could not copy the database before upgrading it, so nothing was changed")

// UpgradeCopy is one opentodo.db.pre-upgrade-<schema>-<timestamp> file.
type UpgradeCopy struct {
	Name      string
	Schema    int
	CreatedAt time.Time
}

// ParseUpgradeCopy reads the file name of an upgrade copy.
func ParseUpgradeCopy(name string) (UpgradeCopy, bool) {
	m := upgradeCopyRE.FindStringSubmatch(name)
	if m == nil {
		return UpgradeCopy{}, false
	}
	schema, err := strconv.Atoi(m[1])
	if err != nil {
		return UpgradeCopy{}, false
	}
	at, err := time.Parse(upgradeCopyLayout, m[2])
	if err != nil {
		return UpgradeCopy{}, false
	}
	return UpgradeCopy{Name: name, Schema: schema, CreatedAt: at}, true
}

// upgradeCopies lists the upgrade copies in dataDir, newest first.
func upgradeCopies(dataDir string) ([]UpgradeCopy, error) {
	entries, err := os.ReadDir(dataDir)
	if err != nil {
		return nil, err
	}
	var out []UpgradeCopy
	for _, e := range entries {
		if c, ok := ParseUpgradeCopy(e.Name()); ok && e.Type().IsRegular() {
			out = append(out, c)
		}
	}
	sort.Slice(out, func(i, j int) bool {
		if !out[i].CreatedAt.Equal(out[j].CreatedAt) {
			return out[i].CreatedAt.After(out[j].CreatedAt)
		}
		return out[i].Schema > out[j].Schema
	})
	return out, nil
}

// upgrade migrates the database at dataDir, copying it first when a numbered
// migration is pending. It refuses a database a newer binary migrated.
func upgrade(ctx context.Context, dataDir string, db *sql.DB, o OpenOptions) error {
	current, err := schemaVersion(ctx, db)
	if err != nil {
		return err
	}
	latest := LatestVersion()
	if current > latest {
		return newerDatabase(dataDir, current, latest)
	}
	if current == latest {
		return Migrate(ctx, db)
	}
	release, err := lockUpgrade(ctx, dataDir)
	if err != nil {
		return err
	}
	defer release()
	// Another process may have migrated while this one waited.
	if current, err = schemaVersion(ctx, db); err != nil {
		return err
	}
	if current > latest {
		return newerDatabase(dataDir, current, latest)
	}
	if current > 0 && current < latest && !o.NoUpgradeCopy {
		if err := copyBeforeUpgrade(ctx, dataDir, db, current, o); err != nil {
			return fmt.Errorf("%w: %w. Free some space or fix the cause and start again; "+
				"OPENTODO_UPGRADE_COPY=off upgrades without a copy, if you have a backup of your own", ErrUpgradeCopy, err)
		}
	}
	return Migrate(ctx, db)
}

func schemaVersion(ctx context.Context, db *sql.DB) (int, error) {
	var v int
	if err := db.QueryRowContext(ctx, "PRAGMA user_version").Scan(&v); err != nil {
		return 0, fmt.Errorf("read schema version: %w", err)
	}
	return v, nil
}

// newerDatabase explains the refusal and names the way back, when there is one.
func newerDatabase(dataDir string, current, latest int) error {
	err := fmt.Errorf("%w (database schema %d, this version supports up to %d): start that version again", ErrNewerDatabase, current, latest)
	copies, lerr := upgradeCopies(dataDir)
	if lerr != nil {
		return err
	}
	for _, c := range copies {
		if c.Schema <= latest {
			return fmt.Errorf("%w, or go back to the copy made before the upgrade with: opentodo restore --data-dir %s %s", err, dataDir, filepath.Join(dataDir, c.Name))
		}
	}
	return fmt.Errorf("%w, or restore a backup made by this version", err)
}

// lockUpgrade waits for the exclusive upgrade lock.
func lockUpgrade(ctx context.Context, dataDir string) (func(), error) {
	ctx, cancel := context.WithTimeout(ctx, upgradeLockWait)
	defer cancel()
	for {
		release, err := lockFile(dataDir, UpgradeLockFile, false)
		if !errors.Is(err, ErrLocked) {
			return release, err
		}
		select {
		case <-ctx.Done():
			return nil, fmt.Errorf("another opentodo process is still upgrading the database: %w", err)
		case <-time.After(200 * time.Millisecond):
		}
	}
}

// copyBeforeUpgrade writes a consistent copy of the database (its write-ahead
// log included) and removes the copies it replaces. The caller holds the
// upgrade lock. The file gets its final name only once it is complete and on disk.
func copyBeforeUpgrade(ctx context.Context, dataDir string, db *sql.DB, current int, o OpenOptions) error {
	partial := filepath.Join(dataDir, upgradeCopyPartial)
	if err := os.Remove(partial); err != nil && !errors.Is(err, fs.ErrNotExist) {
		return err
	}
	// Make room first: with this copy, only one other schema version stays.
	if err := pruneUpgradeCopies(dataDir, current); err != nil {
		return err
	}
	var pages, unused, pageSize int64
	for _, p := range []struct {
		name string
		to   *int64
	}{{"page_count", &pages}, {"freelist_count", &unused}, {"page_size", &pageSize}} {
		if err := db.QueryRowContext(ctx, "PRAGMA "+p.name).Scan(p.to); err != nil {
			return err
		}
	}
	size := (pages - unused) * pageSize
	probe := o.freeSpace
	if probe == nil {
		probe = FreeSpace
	}
	if free, known, err := probe(dataDir); err == nil && known && free < uint64(size+upgradeCopyMargin) { // #nosec G115 -- a database's size, never negative
		return fmt.Errorf("not enough free disk space: %s needed in %s, %s free",
			textutil.HumanBytes(size+upgradeCopyMargin), dataDir, textutil.HumanBytes(int64(free))) // #nosec G115 -- less than size, an int64
	}

	name := fmt.Sprintf("%s%d-%s", upgradeCopyPrefix, current, o.now().UTC().Format(upgradeCopyLayout))
	slog.Info("copying the database before upgrading it", "schema", current, "to_schema", LatestVersion(), "bytes", size)
	if err := writeUpgradeCopy(ctx, db, partial, filepath.Join(dataDir, name)); err != nil {
		_ = os.Remove(partial)
		return err
	}
	slog.Info("database copied; the copy is the way back to the previous version", "copy", name)

	copies, err := upgradeCopies(dataDir)
	if err != nil {
		return err
	}
	for _, c := range copies {
		if c.Schema == current && c.Name != name {
			removeUpgradeCopy(dataDir, c.Name)
		}
	}
	return nil
}

func writeUpgradeCopy(ctx context.Context, db *sql.DB, partial, final string) error {
	// Created here for its mode: VACUUM INTO accepts an existing empty file.
	f, err := os.OpenFile(partial, os.O_RDWR|os.O_CREATE|os.O_EXCL, 0o600)
	if err != nil {
		return err
	}
	defer f.Close()
	if _, err := db.ExecContext(ctx, `VACUUM INTO ?`, partial); err != nil {
		return err
	}
	if err := f.Sync(); err != nil {
		return err
	}
	if err := f.Close(); err != nil {
		return err
	}
	if err := os.Rename(partial, final); err != nil {
		return err
	}
	if d, err := os.Open(filepath.Dir(final)); err == nil {
		_ = d.Sync()
		_ = d.Close()
	}
	return nil
}

// pruneUpgradeCopies removes the copies of every schema version but current
// and the most recently copied others, so a failing upgrade that is tried
// again never pushes out the copy of the version that worked.
func pruneUpgradeCopies(dataDir string, current int) error {
	copies, err := upgradeCopies(dataDir)
	if err != nil {
		return err
	}
	kept := map[int]bool{}
	for _, c := range copies {
		switch {
		case c.Schema == current:
		case !kept[c.Schema] && len(kept) < upgradeCopySchemas-1:
			kept[c.Schema] = true
		default:
			removeUpgradeCopy(dataDir, c.Name)
		}
	}
	return nil
}

func removeUpgradeCopy(dataDir, name string) {
	if err := os.Remove(filepath.Join(dataDir, name)); err != nil {
		slog.Warn("could not remove an old database copy", "copy", name, "err", err)
	}
}
