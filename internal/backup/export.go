package backup

import (
	"context"
	"errors"
	"fmt"
	"io"
	"os"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/store"
)

// ErrExportBusy is returned while another download of the server streams.
var ErrExportBusy = errors.New("another download of the server is in progress")

// PreparedExport is a download of the whole server whose snapshot is taken
// and whose archive is not written yet: everything that can fail before the
// first byte has failed already, so a caller answers an error status instead
// of an empty file. Close it once, after Write or instead of it.
type PreparedExport struct {
	s           *Service
	snap        string
	name        string
	passphrase  string
	manifest    Manifest
	attachments []archivedFile
}

// Name is the archive's file name, for a download's Content-Disposition.
func (p *PreparedExport) Name() string { return p.name }

// Encrypted reports whether the archive is encrypted with the backup passphrase.
func (p *PreparedExport) Encrypted() bool { return p.passphrase != "" }

// Write writes the archive to w.
func (p *PreparedExport) Write(w io.Writer) error {
	o := archiveOptions{compress: true, passphrase: p.passphrase, extras: p.s.extraFiles(), attachments: p.attachments}
	if err := writeArchive(w, p.snap, p.manifest, o); err != nil {
		return fmt.Errorf("write archive: %w", err)
	}
	return nil
}

// Close removes the snapshot and lets the next download start.
func (p *PreparedExport) Close() {
	_ = os.Remove(p.snap) // a leftover is swept by sweepTemp
	p.s.exportMu.Unlock()
}

// PrepareExport readies the whole data directory as one compressed backup
// archive: the same format scheduled backups write and `opentodo restore`
// reads (OpenSpec `multi-tenant-host`: a hosted tenant's export and owner
// download; `backups`: the self-hosted owner's download). With encrypt it is
// encrypted with the stored backup passphrase, as scheduled backups are; when
// the secrets cannot be read it fails rather than send the archive in the
// clear. One export runs at a time (ErrExportBusy), and only with room for
// the snapshot (ErrBackupStorage). It needs no destination and records
// nothing; the caller audits it. The database is snapshotted first, so writes
// may continue.
func (s *Service) PrepareExport(ctx context.Context, encrypt bool) (*PreparedExport, error) {
	if !s.exportMu.TryLock() {
		return nil, ErrExportBusy
	}
	p, err := s.prepareExport(ctx, encrypt)
	if err != nil {
		s.exportMu.Unlock()
		return nil, err
	}
	return p, nil
}

func (s *Service) prepareExport(ctx context.Context, encrypt bool) (*PreparedExport, error) {
	p := &PreparedExport{s: s}
	if encrypt {
		sec, err := s.secrets.Load()
		if err != nil {
			return nil, fmt.Errorf("read backup secrets: %w", err)
		}
		p.passphrase = sec.Value(SecretPassphrase)
	}
	gen, err := s.generation(ctx)
	if err != nil {
		return nil, err
	}
	var schema int
	if err := s.db.QueryRowContext(ctx, "PRAGMA user_version").Scan(&schema); err != nil {
		return nil, err
	}
	if p.attachments, err = attachmentFiles(s.dataDir); err != nil {
		return nil, fmt.Errorf("list attachments: %w", err)
	}
	dbPath := store.DBPath(s.dataDir)
	if err := ensureSpace(s.freeSpace, s.dataDir, fileSize(dbPath)+fileSize(dbPath+"-wal"), ErrBackupStorage); err != nil {
		return nil, err
	}
	now := s.now()
	p.name = ArchiveName(now, gen, true, p.passphrase != "")
	p.manifest = Manifest{Format: ManifestFormat, FormatVersion: ManifestVersion, AppVersion: s.version, SchemaVersion: schema,
		CreatedAt: now.UTC().Format(time.RFC3339), Generation: gen}
	if p.snap, err = s.snapshot(ctx); err != nil {
		return nil, err
	}
	return p, nil
}

// ExportName is the file name an unencrypted export would get now.
func (s *Service) ExportName(ctx context.Context) (string, error) {
	gen, err := s.generation(ctx)
	if err != nil {
		return "", err
	}
	return ArchiveName(s.now(), gen, true, false), nil
}

// Export writes the whole data directory as one compressed, unencrypted
// archive to w (a host's tenant export, internal/host).
func (s *Service) Export(ctx context.Context, w io.Writer) error {
	p, err := s.PrepareExport(ctx, false)
	if err != nil {
		return err
	}
	defer p.Close()
	return p.Write(w)
}

// RunIfDue performs a scheduled backup when one is due: one run of the
// tenant's "backup" job (internal/jobs). It marks runs a previous process left
// "running" as interrupted first (on a host, the tenant may have been open in
// a process that stopped). The run is cancelled by shutdown (Stop) as well as
// by ctx.
func (s *Service) RunIfDue(ctx context.Context) {
	if err := s.markInterrupted(context.WithoutCancel(ctx)); err != nil {
		s.log.Error("backup: mark interrupted runs", "err", err)
	}
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	stop := context.AfterFunc(s.life, cancel)
	defer stop()
	s.runIfDue(ctx)
}
