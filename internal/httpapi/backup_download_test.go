package httpapi

import (
	"errors"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/backup"
)

// downloadArchive saves GET /api/v1/export/archive of e's session to a file
// named as the server named it, and returns the response headers' values.
func downloadArchive(t *testing.T, e *env) (path, contentType, cacheControl string) {
	t.Helper()
	resp, body := e.rawDo("GET", "/api/v1/export/archive", nil)
	if resp.StatusCode != 200 {
		t.Fatalf("download = %d %s", resp.StatusCode, body)
	}
	cd := resp.Header.Get("Content-Disposition")
	name := strings.TrimSuffix(strings.TrimPrefix(cd, `attachment; filename="`), `"`)
	if !strings.HasPrefix(name, "opentodo-") || strings.ContainsAny(name, `/\"`) {
		t.Fatalf("Content-Disposition = %q", cd)
	}
	path = filepath.Join(t.TempDir(), name)
	if err := os.WriteFile(path, []byte(body), 0o600); err != nil {
		t.Fatal(err)
	}
	return path, resp.Header.Get("Content-Type"), resp.Header.Get("Cache-Control")
}

// backups "Download a backup from the browser": a self-hosted owner downloads
// the whole server, `opentodo restore` reads it, and the download is audited.
func TestSelfHostedOwnerDownloadsBackup(t *testing.T) {
	e, _, _ := backupEnv(t)
	path, ct, cc := downloadArchive(t, e)
	if ct != "application/gzip" || cc != "no-store" || !strings.HasSuffix(path, ".tar.gz") {
		t.Fatalf("download: %s, %s, %s", path, ct, cc)
	}
	dir := t.TempDir()
	if _, err := backup.Restore(backup.RestoreOptions{DataDir: dir, Archive: path}); err != nil {
		t.Fatalf("restore: %v", err)
	}
	var n int
	e.db.QueryRow(`SELECT COUNT(*) FROM audit_events WHERE name = 'export.requested' AND details LIKE '%archive%'`).Scan(&n)
	if n != 1 {
		t.Fatalf("export.requested events = %d", n)
	}
}

// With a backup passphrase the download is encrypted with it, like every
// scheduled backup, and needs it to restore.
func TestBackupDownloadHonoursPassphrase(t *testing.T) {
	e, _, _ := backupEnv(t)
	const phrase = "PASSPHRASE-abc-123"
	resp, out := putSettings(e, backup.DefaultSettings(), map[string]any{"passphrase": phrase})
	e.mustStatus(resp, 200, out)
	path, ct, _ := downloadArchive(t, e)
	if ct != "application/octet-stream" || !strings.HasSuffix(path, ".tar.gz.enc") {
		t.Fatalf("encrypted download: %s, %s", path, ct)
	}
	if _, err := backup.Restore(backup.RestoreOptions{DataDir: t.TempDir(), Archive: path}); !errors.Is(err, backup.ErrPassphraseRequired) {
		t.Fatalf("restore without the passphrase: %v", err)
	}
	if _, err := backup.Restore(backup.RestoreOptions{DataDir: t.TempDir(), Archive: path, Passphrase: phrase}); err != nil {
		t.Fatalf("restore with the passphrase: %v", err)
	}
}

// Nobody but the owner gets the archive: not anonymously, not a member, not a
// full or read token (an admin token and a fresh session may; the route
// matrix in policy_test.go checks freshness and the demo).
func TestBackupDownloadIsOwnerOnly(t *testing.T) {
	e, _, _ := backupEnv(t)
	anon := newClientFor(e)
	resp, out := anon.do("GET", "/api/v1/export/archive", nil)
	anon.mustStatus(resp, 401, out)

	for scope, want := range map[string]int{"read": 403, "full": 403, "admin": 200} {
		resp, out := e.do("POST", "/api/v1/tokens", map[string]string{"name": scope, "scope": scope})
		e.mustStatus(resp, 201, out)
		req, _ := http.NewRequest("GET", e.srv.URL+"/api/v1/export/archive", nil)
		req.Header.Set("Authorization", "Bearer "+out["secret"].(string))
		r, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		_, _ = io.Copy(io.Discard, r.Body)
		r.Body.Close()
		if r.StatusCode != want {
			t.Fatalf("%s token = %d, want %d", scope, r.StatusCode, want)
		}
	}

	_, secret, _ := e.invite(map[string]any{})
	member := newClientFor(e)
	resp, out = member.do("POST", "/api/v1/auth/register", map[string]string{"email": "m@example.com", "password": "another long password", "invitation": secret})
	member.mustStatus(resp, 201, out)
	resp, out = member.do("GET", "/api/v1/export/archive", nil)
	member.mustStatus(resp, 403, out)
	if errCode(out) != "forbidden" {
		t.Fatalf("member code = %s", errCode(out))
	}
}

// A link or a page on another site cannot make the owner's browser save the
// archive: a navigation or a request marked cross-site is refused, and only
// the app's own fetch gets the file.
func TestBackupDownloadRefusesCrossSite(t *testing.T) {
	e, _, _ := backupEnv(t)
	for name, headers := range map[string][2]string{
		"navigation": {"Sec-Fetch-Mode", "navigate"},
		"cross-site": {"Sec-Fetch-Site", "cross-site"},
		"origin":     {"Origin", "https://evil.example"},
	} {
		resp, out := e.do("GET", "/api/v1/export/archive", nil, headers[0], headers[1])
		if resp.StatusCode != 403 || errCode(out) != "bad_origin" {
			t.Fatalf("%s: %d %v", name, resp.StatusCode, out)
		}
	}
	resp, out := e.do("GET", "/api/v1/export/archive", nil, "Sec-Fetch-Site", "same-origin")
	if resp.StatusCode != 200 {
		t.Fatalf("same-origin fetch: %d %v", resp.StatusCode, out)
	}
}
