package auth

import (
	"context"
	"database/sql"
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/store"
)

// A new account's default workspace starts with the core only (issue #2746);
// a demo sandbox account keeps every feature.
func TestNewAccountStartsWithCore(t *testing.T) {
	s, db := newService(t, true)
	owner := mustOwner(t, s)
	sandbox, err := s.CreatePasswordlessAccount(context.Background(), "sandbox-1@demo.invalid", "Visitor")
	if err != nil {
		t.Fatal(err)
	}
	features := func(userID string) sql.NullString {
		var raw sql.NullString
		if err := db.QueryRow(`SELECT features FROM workspaces WHERE id = ?`, store.DefaultWorkspaceID(userID)).Scan(&raw); err != nil {
			t.Fatal(err)
		}
		return raw
	}
	if got := features(owner.ID); got.String != store.CoreFeatures {
		t.Fatalf("new account features = %q, want %q", got.String, store.CoreFeatures)
	}
	if got := features(sandbox.ID); got.Valid && got.String != "{}" {
		t.Fatalf("sandbox features = %q, want none", got.String)
	}
}
