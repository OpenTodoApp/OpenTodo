package auth

import (
	"context"
	"errors"
	"regexp"
	"strings"
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/syncscope"
)

func TestAppPasswordLifecycle(t *testing.T) {
	ctx := context.Background()
	s, db := newService(t, false)
	owner := mustOwner(t, s)
	p, secret, err := s.CreateAppPassword(ctx, owner.ID, "  iPhone  ")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(secret, AppPasswordPrefix) || p.Name != "iPhone" {
		t.Fatalf("created %+v %q", p, secret)
	}
	// Stored only as a hash.
	if n := countRows(t, db, "SELECT COUNT(*) FROM app_passwords WHERE hash = ?", secret); n != 0 {
		t.Fatal("secret stored in clear")
	}
	u, id, err := s.UserByAppPassword(ctx, " "+strings.ToUpper(owner.Email)+" ", secret)
	if err != nil || u.ID != owner.ID || id != p.ID {
		t.Fatalf("lookup: %v %v", u, err)
	}
	list, err := s.ListAppPasswords(ctx, owner.ID)
	if err != nil || len(list) != 1 || list[0].LastUsedAt == nil || list[0].RevokedAt != nil {
		t.Fatalf("list %+v %v", list, err)
	}
	if _, _, err := s.UserByAppPassword(ctx, "someone@else.org", secret); !errors.Is(err, ErrNotFound) {
		t.Fatal("wrong email accepted")
	}
	if err := s.RevokeAppPassword(ctx, "other-user", p.ID); !errors.Is(err, ErrNotFound) {
		t.Fatal("foreign revoke accepted")
	}
	if err := s.RevokeAppPassword(ctx, owner.ID, p.ID); err != nil {
		t.Fatal(err)
	}
	if _, _, err := s.UserByAppPassword(ctx, owner.Email, secret); !errors.Is(err, ErrNotFound) {
		t.Fatal("revoked password accepted")
	}
	if err := s.RevokeAppPassword(ctx, owner.ID, p.ID); !errors.Is(err, ErrNotFound) {
		t.Fatal("double revoke")
	}
	if n := countRows(t, db, "SELECT COUNT(*) FROM audit_events WHERE name IN ('app_password.created','app_password.revoked')"); n != 2 {
		t.Fatalf("audit events = %d", n)
	}
}

func TestAppPasswordIsNotAnAPIToken(t *testing.T) {
	ctx := context.Background()
	s, _ := newService(t, false)
	owner := mustOwner(t, s)
	_, secret, err := s.CreateAppPassword(ctx, owner.ID, "")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := s.UserByToken(ctx, secret); !errors.Is(err, ErrNotFound) {
		t.Fatal("app password works as an API token")
	}
	_, token, err := s.CreateToken(ctx, owner.ID, "cli")
	if err != nil {
		t.Fatal(err)
	}
	if _, _, err := s.UserByAppPassword(ctx, owner.Email, token); !errors.Is(err, ErrNotFound) {
		t.Fatal("API token works as an app password")
	}
}

func TestContactsPassword(t *testing.T) {
	ctx := context.Background()
	s, _ := newService(t, false)
	owner := mustOwner(t, s)
	p, secret, err := s.CreateContactsPassword(ctx, owner.ID, " Pixel ")
	if err != nil || !p.Contacts || p.Name != "Pixel" {
		t.Fatalf("created %+v %v", p, err)
	}
	if !regexp.MustCompile(`^otap_([a-km-np-z2-9]{5}-){3}[a-km-np-z2-9]{5}$`).MatchString(secret) {
		t.Fatalf("secret %q", secret)
	}
	_, got, err := s.AppPasswordUser(ctx, owner.Email, secret)
	if err != nil || !got.Contacts || got.Events {
		t.Fatalf("lookup %+v %v", got, err)
	}
	// A binary that knows no contacts passwords reads only the scope: no list is in it.
	if got.Scope.IsAll() || got.Scope.Includes(syncscope.Place{Workspace: "w", Projects: []string{"p"}}) || got.Scope.Includes(syncscope.Place{Workspace: ""}) {
		t.Fatalf("scope %+v", got.Scope)
	}
	if _, err := s.SetAppPasswordScope(ctx, owner.ID, p.ID, syncscope.Everything()); !errors.Is(err, ErrNotFound) {
		t.Fatalf("a contacts password got lists: %v", err)
	}
	_, calendar, err := s.CreateAppPassword(ctx, owner.ID, "")
	if err != nil {
		t.Fatal(err)
	}
	if _, got, err = s.AppPasswordUser(ctx, owner.Email, calendar); err != nil || got.Contacts {
		t.Fatalf("a calendar password reaches contacts: %+v %v", got, err)
	}
	if list, err := s.ListAppPasswords(ctx, owner.ID); err != nil || len(list) != 2 || list[0].Contacts == list[1].Contacts {
		t.Fatalf("list %+v %v", list, err)
	}
	var stored string
	if err := s.db.QueryRowContext(ctx, `SELECT scope FROM app_password_scopes WHERE app_password_id = ?`, p.ID).Scan(&stored); err != nil || syncscope.Parse(stored).IsAll() {
		t.Fatalf("stored scope %q %v", stored, err)
	}
	// It ends as any other: on its own, and with everything else.
	if err := s.RevokeAppPassword(ctx, owner.ID, p.ID); err != nil {
		t.Fatal(err)
	}
	if _, _, err := s.AppPasswordUser(ctx, owner.Email, secret); err == nil {
		t.Fatal("a revoked contacts password works")
	}
	if _, secret, err = s.CreateContactsPassword(ctx, owner.ID, ""); err != nil {
		t.Fatal(err)
	}
	if err := s.SignOutEverywhere(ctx, owner.ID); err != nil {
		t.Fatal(err)
	}
	if _, _, err := s.AppPasswordUser(ctx, owner.Email, secret); err == nil {
		t.Fatal("a contacts password outlived signing out everywhere")
	}
}
