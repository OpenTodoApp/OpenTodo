package auth

import (
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/store/storetest"
)

// TestSetupTokenFile (companion-setup D1): the token is read from its file at
// each first registration, so a companion may write it after the server
// started; a missing or empty file means no token, a short one refuses.
func TestSetupTokenFile(t *testing.T) {
	fresh := func(t *testing.T) (*Service, string) {
		db, err := storetest.OpenDir(t.TempDir())
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { db.Close() })
		s := NewService(db, time.Hour, false)
		file := filepath.Join(t.TempDir(), "setup-token")
		s.SetSetupTokenFile(file)
		return s, file
	}
	const token = "0123456789abcdef-companion"

	t.Run("written after start", func(t *testing.T) {
		s, file := fresh(t)
		if s.SetupTokenRequired() {
			t.Fatal("required before the file exists")
		}
		if err := os.WriteFile(file, []byte(token+"\n"), 0o600); err != nil {
			t.Fatal(err)
		}
		if !s.SetupTokenRequired() {
			t.Fatal("not required once the file holds a token")
		}
		if _, err := s.RegisterFrom(t.Context(), "o@example.com", "", "correct horse battery", "", "wrong-0123456789abcdef", SetupFrom{Local: true}); err != ErrSetupTokenInvalid {
			t.Fatalf("wrong token: %v", err)
		}
		if _, err := s.RegisterFrom(t.Context(), "o@example.com", "", "correct horse battery", "", "", SetupFrom{Local: true}); err != ErrSetupTokenInvalid {
			t.Fatalf("no token: %v", err)
		}
		u, err := s.RegisterFrom(t.Context(), "o@example.com", "", "correct horse battery", "", token, SetupFrom{})
		if err != nil || u.Role != "owner" {
			t.Fatalf("the file's token: %v %v", u, err)
		}
	})

	t.Run("empty file", func(t *testing.T) {
		s, file := fresh(t)
		if err := os.WriteFile(file, []byte("  \n"), 0o600); err != nil {
			t.Fatal(err)
		}
		if s.SetupTokenRequired() {
			t.Fatal("an empty file requires a token")
		}
		if u, err := s.RegisterFrom(t.Context(), "o@example.com", "", "correct horse battery", "", "", SetupFrom{Local: true}); err != nil || u.Role != "owner" {
			t.Fatalf("empty file: %v %v", u, err)
		}
	})

	t.Run("short token", func(t *testing.T) {
		s, file := fresh(t)
		if err := os.WriteFile(file, []byte("short"), 0o600); err != nil {
			t.Fatal(err)
		}
		if !s.SetupTokenRequired() {
			t.Fatal("a short token must still guard the first account")
		}
		if _, err := s.RegisterFrom(t.Context(), "o@example.com", "", "correct horse battery", "", "short", SetupFrom{Local: true}); err != ErrSetupTokenInvalid {
			t.Fatalf("short token accepted: %v", err)
		}
	})
}
