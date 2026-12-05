package auth

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"testing"
	"time"
)

// member-add-consent D3: one row per target and address, refreshed while
// open, kept after a decline until it expires, at most 50 open per target,
// pruned once expired, and dropped with the inviter's deactivation.
func TestMemberInvitationStore(t *testing.T) {
	ctx := context.Background()
	s, _ := newService(t, true)
	now := time.Now()
	s.SetClock(func() time.Time { return now })
	owner := mustOwner(t, s)
	bob, err := s.Register(ctx, "bob@example.com", "Bob", "correct horse battery", "")
	if err != nil {
		t.Fatal(err)
	}

	inv, outcome, err := s.InviteMember(ctx, InvitationProject, "p1", owner.ID, bob, " BOB@example.com ", "viewer")
	if err != nil || outcome != InviteCreated || inv.InviteeID != bob.ID || inv.ExpiresAt != now.Add(MemberInvitationTTL).UnixMilli() {
		t.Fatalf("create = %+v %v %v", inv, outcome, err)
	}
	placeholder, outcome, err := s.InviteMember(ctx, InvitationProject, "p1", owner.ID, nil, "nobody@example.com", "viewer")
	if err != nil || outcome != InviteCreated || placeholder.InviteeID != "" {
		t.Fatalf("placeholder = %+v %v %v", placeholder, outcome, err)
	}
	again, outcome, err := s.InviteMember(ctx, InvitationProject, "p1", owner.ID, bob, "bob@example.com", "editor")
	if err != nil || outcome != InviteRefreshed || again.ID != inv.ID {
		t.Fatalf("refresh = %+v %v %v", again, outcome, err)
	}
	pending, err := s.PendingMembers(ctx, InvitationProject, "p1")
	if err != nil || len(pending) != 2 || pending[0].Email != "bob@example.com" || pending[0].Role != "editor" || pending[1].Email != "nobody@example.com" {
		t.Fatalf("pending = %+v %v", pending, err)
	}
	mine, err := s.MemberInvitations(ctx, bob.ID)
	if err != nil || len(mine) != 1 || mine[0].InviterName != "Owner" || mine[0].Role != "editor" {
		t.Fatalf("bob's = %+v %v", mine, err)
	}
	if _, err := s.MemberInvitationFor(ctx, owner.ID, inv.ID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("someone else's invitation = %v", err)
	}

	// A decline is kept, so asking again stores nothing until it expires.
	if _, err := s.DeclineMemberInvitation(ctx, bob.ID, inv.ID); err != nil {
		t.Fatal(err)
	}
	if _, outcome, err := s.InviteMember(ctx, InvitationProject, "p1", owner.ID, bob, "bob@example.com", "viewer"); err != nil || outcome != InviteDeclined {
		t.Fatalf("after decline = %v %v", outcome, err)
	}
	if mine, _ := s.MemberInvitations(ctx, bob.ID); len(mine) != 0 {
		t.Fatalf("declined still listed: %+v", mine)
	}

	// Cancel removes an open one; an unknown or answered id is not found.
	if _, err := s.CancelMemberInvitation(ctx, InvitationProject, "p1", placeholder.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := s.CancelMemberInvitation(ctx, InvitationProject, "p1", inv.ID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("cancel a declined one = %v", err)
	}

	// At most 50 open per target.
	for i := range MaxOpenMemberInvitations {
		if _, _, err := s.InviteMember(ctx, InvitationWorkspace, "w1", owner.ID, nil, fmt.Sprintf("p%d@example.com", i), "member"); err != nil {
			t.Fatal(err)
		}
	}
	if _, _, err := s.InviteMember(ctx, InvitationWorkspace, "w1", owner.ID, nil, "one-more@example.com", "member"); !errors.Is(err, ErrInvitationLimit) {
		t.Fatalf("51st = %v", err)
	}

	// Expired rows, declined ones included, are pruned; a new ask then works.
	now = now.Add(MemberInvitationTTL + time.Minute)
	if n, err := s.PruneMemberInvitations(ctx); err != nil || n != 51 {
		t.Fatalf("pruned %d %v", n, err)
	}
	if _, outcome, err := s.InviteMember(ctx, InvitationProject, "p1", owner.ID, bob, "bob@example.com", "viewer"); err != nil || outcome != InviteCreated {
		t.Fatalf("after expiry = %v %v", outcome, err)
	}

	// Deactivating the inviter drops their open invitations.
	if _, _, err := s.InviteMember(ctx, InvitationProject, "p2", bob.ID, nil, "someone@example.com", "viewer"); err != nil {
		t.Fatal(err)
	}
	if active, err := s.InviterActive(ctx, bob.ID); err != nil || !active {
		t.Fatalf("active = %v %v", active, err)
	}
	if _, err := s.Deactivate(ctx, owner.ID, bob.ID); err != nil {
		t.Fatal(err)
	}
	if active, _ := s.InviterActive(ctx, bob.ID); active {
		t.Fatal("a deactivated inviter is active")
	}
	if pending, _ := s.PendingMembers(ctx, InvitationProject, "p2"); len(pending) != 0 {
		t.Fatalf("a deactivated inviter's invitations stay: %+v", pending)
	}
}

// #2174: a placeholder whose address later names an account becomes that
// account's invitation and the caller is told to announce it
// (InviteAddressed); asking again afterwards is a plain refresh.
func TestMemberInvitationPlaceholderAddressed(t *testing.T) {
	ctx := context.Background()
	s, _ := newService(t, true)
	now := time.Now()
	s.SetClock(func() time.Time { return now })
	owner := mustOwner(t, s)
	placeholder, outcome, err := s.InviteMember(ctx, InvitationProject, "p1", owner.ID, nil, "late@example.com", "viewer")
	if err != nil || outcome != InviteCreated || placeholder.InviteeID != "" {
		t.Fatalf("placeholder = %+v %v %v", placeholder, outcome, err)
	}
	now = now.Add(48 * time.Hour)
	late, err := s.Register(ctx, "late@example.com", "Late", "correct horse battery", "")
	if err != nil {
		t.Fatal(err)
	}
	if mine, _ := s.MemberInvitations(ctx, late.ID); len(mine) != 0 {
		t.Fatalf("a placeholder reached the new account: %+v", mine)
	}
	inv, outcome, err := s.InviteMember(ctx, InvitationProject, "p1", owner.ID, late, "late@example.com", "editor")
	if err != nil || outcome != InviteAddressed || inv.ID != placeholder.ID || inv.InviteeID != late.ID ||
		inv.CreatedAt != placeholder.CreatedAt || inv.ExpiresAt != placeholder.ExpiresAt {
		t.Fatalf("addressed = %+v %v %v", inv, outcome, err)
	}
	mine, err := s.MemberInvitations(ctx, late.ID)
	if err != nil || len(mine) != 1 || mine[0].Role != "editor" || mine[0].ExpiresAt != placeholder.ExpiresAt {
		t.Fatalf("late's = %+v %v", mine, err)
	}
	if _, outcome, err := s.InviteMember(ctx, InvitationProject, "p1", owner.ID, late, "late@example.com", "viewer"); err != nil || outcome != InviteRefreshed {
		t.Fatalf("asked again = %v %v", outcome, err)
	}
	// An unknown address asked again stays a placeholder.
	if _, outcome, err := s.InviteMember(ctx, InvitationProject, "p1", owner.ID, nil, "nobody@example.com", "viewer"); err != nil || outcome != InviteCreated {
		t.Fatal(outcome, err)
	}
	if _, outcome, err := s.InviteMember(ctx, InvitationProject, "p1", owner.ID, nil, "nobody@example.com", "viewer"); err != nil || outcome != InviteRefreshed {
		t.Fatalf("placeholder asked again = %v %v", outcome, err)
	}
}

// #2174, member-add-consent D2: what owners and admins see of an invitation
// never tells whether its address has gained an account since it was asked,
// for an open placeholder asked again and for an expired one asked again.
func TestMemberInvitationAddressedLooksLikePlaceholder(t *testing.T) {
	ctx := context.Background()
	s, _ := newService(t, true)
	now := time.Now()
	s.SetClock(func() time.Time { return now })
	owner := mustOwner(t, s)
	admin, err := s.Register(ctx, "admin@example.com", "Admin", "correct horse battery", "")
	if err != nil {
		t.Fatal(err)
	}
	ask := func(target string, by *User, invitee *User, email string) {
		t.Helper()
		if _, _, err := s.InviteMember(ctx, InvitationProject, target, by.ID, invitee, email, "viewer"); err != nil {
			t.Fatal(err)
		}
	}
	// The same view without the address, which differs by design.
	view := func(target string) []PendingMember {
		t.Helper()
		pending, err := s.PendingMembers(ctx, InvitationProject, target)
		if err != nil {
			t.Fatal(err)
		}
		for i := range pending {
			pending[i].ID, pending[i].Email = "", ""
		}
		return pending
	}
	same := func(step string) {
		t.Helper()
		a, b := view("gained"), view("unknown")
		if fmt.Sprint(a) != fmt.Sprint(b) {
			t.Fatalf("%s: gained %+v, unknown %+v", step, a, b)
		}
	}
	ask("gained", owner, nil, "late@example.com")
	ask("unknown", owner, nil, "nobody@example.com")
	same("placeholders")

	now = now.Add(48 * time.Hour)
	late, err := s.Register(ctx, "late@example.com", "Late", "correct horse battery", "")
	if err != nil {
		t.Fatal(err)
	}
	// Asked again by another admin with another role: only those change.
	if _, outcome, err := s.InviteMember(ctx, InvitationProject, "gained", admin.ID, late, "late@example.com", "editor"); err != nil || outcome != InviteAddressed {
		t.Fatalf("addressed = %v %v", outcome, err)
	}
	if _, _, err := s.InviteMember(ctx, InvitationProject, "unknown", admin.ID, nil, "nobody@example.com", "editor"); err != nil {
		t.Fatal(err)
	}
	same("asked again while open")
	if v := view("gained"); len(v) != 1 || v[0].Role != "editor" || v[0].InvitedBy != admin.ID || v[0].CreatedAt != now.Add(-48*time.Hour).UnixMilli() {
		t.Fatalf("addressed row = %+v", v)
	}

	// Expired, then asked again: both start afresh the same way.
	now = now.Add(MemberInvitationTTL)
	same("expired")
	ask("gained", owner, late, "late@example.com")
	ask("unknown", owner, nil, "nobody@example.com")
	same("asked again after expiry")
	if v := view("gained"); len(v) != 1 || v[0].CreatedAt != now.UnixMilli() || v[0].ExpiresAt != now.Add(MemberInvitationTTL).UnixMilli() {
		t.Fatalf("after expiry = %+v", v)
	}
}

// share-sub-projects D4: a project invitation records the sub-projects the
// inviter included until it is accepted; asking again takes the latest list,
// a placeholder that gains an account keeps it, and a workspace never has one.
func TestMemberInvitationSubprojects(t *testing.T) {
	ctx := context.Background()
	s, _ := newService(t, true)
	owner := mustOwner(t, s)
	bob, err := s.Register(ctx, "bob@example.com", "Bob", "correct horse battery", "")
	if err != nil {
		t.Fatal(err)
	}
	stored := func(id string) string {
		t.Helper()
		inv, err := s.MemberInvitationFor(ctx, bob.ID, id)
		if err != nil {
			t.Fatal(err)
		}
		return strings.Join(inv.Subprojects, ",")
	}
	inv, _, err := s.InviteMemberTree(ctx, InvitationProject, "p1", owner.ID, bob, "bob@example.com", "editor", []string{"s1", "s2"})
	if err != nil || strings.Join(inv.Subprojects, ",") != "s1,s2" || stored(inv.ID) != "s1,s2" {
		t.Fatalf("create = %+v %v", inv, err)
	}
	if _, outcome, err := s.InviteMemberTree(ctx, InvitationProject, "p1", owner.ID, bob, "bob@example.com", "editor", nil); err != nil || outcome != InviteRefreshed || stored(inv.ID) != "" {
		t.Fatalf("refresh without = %v %v", outcome, err)
	}
	if _, _, err := s.InviteMember(ctx, InvitationProject, "p2", owner.ID, bob, "bob@example.com", "editor"); err != nil {
		t.Fatal(err)
	}
	mine, err := s.MemberInvitations(ctx, bob.ID)
	if err != nil || len(mine) != 2 || mine[0].Subprojects != nil || mine[1].Subprojects != nil {
		t.Fatalf("listed = %+v %v", mine, err)
	}
	// A placeholder keeps the list once its address gains an account.
	if _, _, err := s.InviteMemberTree(ctx, InvitationProject, "p3", owner.ID, nil, "late@example.com", "viewer", []string{"s3"}); err != nil {
		t.Fatal(err)
	}
	late, err := s.Register(ctx, "late@example.com", "Late", "correct horse battery", "")
	if err != nil {
		t.Fatal(err)
	}
	addressed, outcome, err := s.InviteMemberTree(ctx, InvitationProject, "p3", owner.ID, late, "late@example.com", "viewer", []string{"s3"})
	if err != nil || outcome != InviteAddressed || strings.Join(addressed.Subprojects, ",") != "s3" {
		t.Fatalf("addressed = %+v %v %v", addressed, outcome, err)
	}
	if got, err := s.MemberInvitationFor(ctx, late.ID, addressed.ID); err != nil || strings.Join(got.Subprojects, ",") != "s3" {
		t.Fatalf("late's = %+v %v", got, err)
	}
	// A workspace invitation stores NULL, whatever is asked.
	ws, _, err := s.InviteMemberTree(ctx, InvitationWorkspace, "w1", owner.ID, bob, "bob@example.com", "member", []string{"s1"})
	if err != nil || ws.Subprojects != nil {
		t.Fatalf("workspace = %+v %v", ws, err)
	}
	var null bool
	if err := s.db.QueryRowContext(ctx, `SELECT subproject_ids IS NULL FROM member_invitations WHERE id = ?`, ws.ID).Scan(&null); err != nil || !null {
		t.Fatalf("workspace column null = %v %v", null, err)
	}
}
