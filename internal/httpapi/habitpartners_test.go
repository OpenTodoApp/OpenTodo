package httpapi

import (
	"encoding/json"
	"maps"
	"strings"
	"testing"
	"time"
)

// OpenSpec change habit-partners: inviting, what a partner sees, cheers, waves,
// sealed notes, thank you, days together and who is refused.

type partnerEnv struct {
	*shareEnv
	run string // alice's habit
}

func newPartnerEnv(t *testing.T) *partnerEnv {
	t.Helper()
	se := newShareEnv(t)
	se.alice.now.Freeze(time.Date(2026, 10, 12, 12, 0, 0, 0, time.Local))
	return &partnerEnv{shareEnv: se, run: newHabit(se.alice, map[string]any{"title": "Run", "habit_color": "blue",
		"description": "SECRET-note", "habit_anchor": "SECRET-anchor", "habit_tiny": "SECRET-tiny"})}
}

func newHabit(c *env, extra map[string]any) string {
	c.t.Helper()
	body := map[string]any{"title": "Run", "due": map[string]any{"date": "2026-10-12"}, "recurrence": "every day", "habit": true}
	maps.Copy(body, extra)
	resp, out := c.do("POST", "/api/v1/tasks", body)
	c.mustStatus(resp, 201, out)
	return out["id"].(string)
}

func partnersOf(c *env) []map[string]any {
	c.t.Helper()
	resp, out := c.do("GET", "/api/v1/habit-partners", nil)
	c.mustStatus(resp, 200, out)
	list := []map[string]any{}
	for _, p := range out["partners"].([]any) {
		list = append(list, p.(map[string]any))
	}
	return list
}

func (pe *partnerEnv) invite(mode string) {
	pe.alice.t.Helper()
	resp, out := pe.alice.do("POST", "/api/v1/habits/"+pe.run+"/partners", map[string]any{"email": "bob@example.com", "mode": mode})
	pe.alice.mustStatus(resp, 202, out)
}

// pair makes bob alice's partner and returns the partnership id.
func (pe *partnerEnv) pair(mode string) string {
	pe.alice.t.Helper()
	pe.invite(mode)
	id := partnersOf(pe.bob)[0]["id"].(string)
	resp, out := pe.bob.do("POST", "/api/v1/habit-partners/"+id+"/accept", map[string]any{})
	pe.bob.mustStatus(resp, 200, out)
	return id
}

func logHabit(c *env, id, state, date string) {
	c.t.Helper()
	resp, out := c.do("POST", "/api/v1/habits/"+id+"/log", map[string]any{"state": state, "date": date})
	c.mustStatus(resp, 200, out)
}

func expect(t *testing.T, c *env, method, path string, body any, status int, code string) {
	t.Helper()
	resp, out := c.do(method, path, body)
	if resp.StatusCode != status || errCode(out) != code {
		t.Fatalf("%s %s %v = %d %v, want %d %s", method, path, body, resp.StatusCode, out, status, code)
	}
}

func notificationsOf(c *env, kind string) []map[string]any {
	c.t.Helper()
	resp, out := c.do("GET", "/api/v1/notifications", nil)
	c.mustStatus(resp, 200, out)
	got := []map[string]any{}
	for _, n := range out["notifications"].([]any) {
		if n := n.(map[string]any); n["kind"] == kind {
			got = append(got, n["payload"].(map[string]any))
		}
	}
	return got
}

// A habit kept some days a week is offered as such, not as "every day".
func TestHabitPartnerInvitationSaysItsTarget(t *testing.T) {
	pe := newPartnerEnv(t)
	resp, out := pe.alice.do("PATCH", "/api/v1/tasks/"+pe.run, map[string]any{"habit_target": 3, "habit_period": "week"})
	pe.alice.mustStatus(resp, 200, out)
	pe.invite("together")
	invited := partnersOf(pe.bob)[0]["invited"].(map[string]any)
	if invited["target"] != float64(3) || invited["period"] != "week" {
		t.Fatalf("invited = %v", invited)
	}
}

func TestHabitPartnerWatch(t *testing.T) {
	pe := newPartnerEnv(t)
	pe.invite("watch")
	// Before accepting: the name and the schedule, no days.
	got := partnersOf(pe.bob)
	if len(got) != 1 || got[0]["status"] != "received" || got[0]["habit"] != nil || got[0]["invited"].(map[string]any)["title"] != "Run" {
		t.Fatalf("invitation = %v", got)
	}
	if n := notificationsOf(pe.bob, "habit_invitation"); len(n) != 1 || n[0]["actorName"] != "alice" || n[0]["habitTitle"] != "Run" {
		t.Fatalf("notification = %v", n)
	}
	id := got[0]["id"].(string)
	expect(t, pe.bob, "POST", "/api/v1/habit-partners/"+id+"/cheers", map[string]any{"text": "Go!"}, 404, "not_found")
	expect(t, pe.carol, "POST", "/api/v1/habit-partners/"+id+"/accept", map[string]any{}, 404, "not_found")
	expect(t, pe.alice, "POST", "/api/v1/habit-partners/"+id+"/accept", map[string]any{}, 404, "not_found")
	resp, out := pe.bob.do("POST", "/api/v1/habit-partners/"+id+"/accept", map[string]any{})
	pe.bob.mustStatus(resp, 200, out)
	expect(t, pe.bob, "POST", "/api/v1/habit-partners/"+id+"/accept", map[string]any{}, 404, "not_found")

	resp, out = pe.alice.do("POST", "/api/v1/habits/"+pe.run+"/log", map[string]any{"state": "done", "note": "SECRET-check-in"})
	pe.alice.mustStatus(resp, 200, out)
	p := partnersOf(pe.bob)[0]
	raw, _ := json.Marshal(p)
	if strings.Contains(string(raw), "SECRET") || strings.Contains(string(raw), pe.run) {
		t.Fatalf("a partner reads more than was shared: %s", raw)
	}
	h := p["habit"].(map[string]any)
	if p["habit_id"] != nil || h["title"] != "Run" || h["color"] != "blue" || h["today_state"] != "done" || h["kept_days"] != float64(1) || len(h["days"].([]any)) != 7 {
		t.Fatalf("view = %v", p)
	}
	// Watching is read-only, and bob gained no rows.
	expect(t, pe.bob, "POST", "/api/v1/habits/"+pe.run+"/log", map[string]any{"state": "done"}, 404, "not_found")
	resp, _ = pe.bob.do("GET", "/api/v1/tasks/"+pe.run, nil)
	if resp.StatusCode != 404 {
		t.Fatalf("bob reads the row: %d", resp.StatusCode)
	}
	// The owner sees who watches, and has no habit of theirs to cheer.
	a := partnersOf(pe.alice)[0]
	if a["habit"] != nil || a["habit_id"] != pe.run || a["person"].(map[string]any)["name"] != "bob" {
		t.Fatalf("owner's side = %v", a)
	}
	expect(t, pe.alice, "POST", "/api/v1/habit-partners/"+id+"/cheers", map[string]any{"text": "Hi"}, 409, "nothing_to_do")
	if len(partnersOf(pe.carol)) != 0 {
		t.Fatal("a third person sees the partnership")
	}
}

func TestHabitPartnerCheers(t *testing.T) {
	pe := newPartnerEnv(t)
	path := "/api/v1/habit-partners/" + pe.pair("watch")
	cheers := path + "/cheers"
	resp, out := pe.bob.do("POST", cheers, map[string]any{"text": " Go Alice! 🎉 "})
	pe.bob.mustStatus(resp, 201, out)
	resp, out = pe.bob.do("POST", cheers, map[string]any{"kind": "wave"})
	pe.bob.mustStatus(resp, 201, out)
	expect(t, pe.bob, "POST", cheers, map[string]any{"kind": "wave"}, 409, "already_waved")
	if p := partnersOf(pe.bob)[0]; p["waved_today"] != true {
		t.Fatalf("waved = %v", p)
	}
	if n := notificationsOf(pe.alice, "habit_cheer"); len(n) != 2 || n[1]["text"] != "Go Alice! 🎉" && n[0]["text"] != "Go Alice! 🎉" {
		t.Fatalf("cheers in the bell = %v", n)
	}
	for _, body := range []map[string]any{{"text": ""}, {"text": strings.Repeat("a", 141)}, {"text": "a\nb"}, {"text": "a\u202eb"}, {"kind": "poke", "text": "x"},
		{"kind": "sealed", "text": "x"}, {"kind": "sealed", "text": "x", "after_days": 101}} {
		expect(t, pe.bob, "POST", cheers, body, 400, "invalid_input")
	}
	// Thank you: the receiver only, told once.
	var cheerID string
	for _, c := range partnersOf(pe.alice)[0]["cheers"].([]any) {
		if c := c.(map[string]any); c["kind"] == "cheer" {
			cheerID = c["id"].(string)
		}
	}
	expect(t, pe.bob, "POST", cheers+"/"+cheerID+"/thanks", nil, 404, "not_found")
	expect(t, pe.carol, "POST", cheers+"/"+cheerID+"/thanks", nil, 404, "not_found")
	for range 2 {
		resp, out = pe.alice.do("POST", cheers+"/"+cheerID+"/thanks", nil)
		pe.alice.mustStatus(resp, 200, out)
	}
	if n := notificationsOf(pe.bob, "habit_thanks"); len(n) != 1 || n[0]["habitTitle"] != "Run" {
		t.Fatalf("thanks = %v", n)
	}
	// No wave once the day is kept, a new one the next day.
	pe.alice.now.Freeze(time.Date(2026, 10, 13, 12, 0, 0, 0, time.Local))
	resp, out = pe.bob.do("POST", cheers, map[string]any{"kind": "wave"})
	pe.bob.mustStatus(resp, 201, out)
	pe.alice.now.Freeze(time.Date(2026, 10, 14, 11, 0, 0, 0, time.Local))
	for _, day := range []string{"2026-10-12", "2026-10-13", "2026-10-14"} {
		logHabit(pe.alice, pe.run, "done", day)
	}
	expect(t, pe.bob, "POST", cheers, map[string]any{"kind": "wave"}, 409, "nothing_to_do")
	// 30 messages in 24 hours: the wave of the 13th is one of them.
	for range 29 {
		resp, out = pe.bob.do("POST", cheers, map[string]any{"text": "👏"})
		pe.bob.mustStatus(resp, 201, out)
	}
	expect(t, pe.bob, "POST", cheers, map[string]any{"text": "👏"}, 429, "rate_limited")
	// Stopping deletes the partnership and every message about it.
	resp, out = pe.bob.do("DELETE", path, nil)
	pe.bob.mustStatus(resp, 200, out)
	if len(partnersOf(pe.alice)) != 0 || len(partnersOf(pe.bob)) != 0 || len(notificationsOf(pe.alice, "habit_cheer")) != 0 {
		t.Fatal("something is left after stopping")
	}
	var left int
	if err := pe.alice.db.QueryRow(`SELECT COUNT(*) FROM habit_cheers`).Scan(&left); err != nil || left != 0 {
		t.Fatalf("cheers left = %d %v", left, err)
	}
}

func TestHabitPartnerSealedNote(t *testing.T) {
	pe := newPartnerEnv(t)
	cheers := "/api/v1/habit-partners/" + pe.pair("watch") + "/cheers"
	resp, out := pe.bob.do("POST", cheers, map[string]any{"kind": "sealed", "text": "Dinner is on me", "after_days": 2})
	pe.bob.mustStatus(resp, 201, out)
	note := func(c *env) map[string]any { return partnersOf(c)[0]["cheers"].([]any)[0].(map[string]any) }
	check := func(step string, opensIn float64, open bool) {
		t.Helper()
		n, text := note(pe.alice), ""
		if open {
			text = "Dinner is on me"
		}
		if n["opens_in"] != opensIn || n["open"] != open || n["text"] != text {
			t.Fatalf("%s = %v", step, n)
		}
	}
	check("sealed", 2, false)
	if raw, _ := json.Marshal(notificationsOf(pe.alice, "habit_cheer")); strings.Contains(string(raw), "Dinner") {
		t.Fatalf("the bell gives the note away: %s", raw)
	}
	expect(t, pe.alice, "POST", cheers+"/"+note(pe.alice)["id"].(string)+"/thanks", nil, 404, "not_found")
	if n := note(pe.bob); n["text"] != "Dinner is on me" || n["mine"] != true {
		t.Fatalf("the sender's own note = %v", n)
	}
	logHabit(pe.alice, pe.run, "done", "2026-10-12")
	check("one day kept", 1, false)
	pe.alice.now.Freeze(time.Date(2026, 10, 13, 12, 0, 0, 0, time.Local))
	logHabit(pe.alice, pe.run, "tiny", "2026-10-13")
	check("two days kept", 0, true)
	logHabit(pe.alice, pe.run, "clear", "2026-10-13")
	check("a day taken back", 0, true)
}

func TestHabitPartnerTogether(t *testing.T) {
	pe := newPartnerEnv(t)
	id := pe.pair("together")
	p := partnersOf(pe.bob)[0]
	bobs := p["habit_id"].(string)
	resp, out := pe.bob.do("GET", "/api/v1/tasks/"+bobs, nil)
	pe.bob.mustStatus(resp, 200, out)
	if raw, _ := json.Marshal(out); strings.Contains(string(raw), "SECRET") || out["title"] != "Run" || out["habit"] != true || out["recurrence"] != "every day" || out["habit_color"] != "blue" {
		t.Fatalf("bob's copy = %s", raw)
	}
	logHabit(pe.alice, pe.run, "done", "2026-10-12")
	logHabit(pe.bob, bobs, "tiny", "2026-10-12")
	pe.alice.now.Freeze(time.Date(2026, 10, 13, 12, 0, 0, 0, time.Local))
	logHabit(pe.alice, pe.run, "done", "2026-10-13")
	pe.alice.now.Freeze(time.Date(2026, 10, 14, 12, 0, 0, 0, time.Local))
	logHabit(pe.alice, pe.run, "done", "2026-10-14")
	logHabit(pe.bob, bobs, "done", "2026-10-14")
	for _, c := range []*env{pe.alice, pe.bob} {
		if p := partnersOf(c)[0]; p["days_together"] != float64(2) || p["habit"] == nil {
			t.Fatalf("together = %v", p)
		}
	}
	// Both can cheer.
	for _, c := range []*env{pe.alice, pe.bob} {
		resp, out := c.do("POST", "/api/v1/habit-partners/"+id+"/cheers", map[string]any{"text": "🙌"})
		c.mustStatus(resp, 201, out)
	}
	// Stopping leaves both their own habit.
	resp, out = pe.alice.do("DELETE", "/api/v1/habit-partners/"+id, nil)
	pe.alice.mustStatus(resp, 200, out)
	resp, out = pe.bob.do("GET", "/api/v1/habits/"+bobs, nil)
	pe.bob.mustStatus(resp, 200, out)
}

func TestHabitPartnerTogetherWithOwnHabit(t *testing.T) {
	pe := newPartnerEnv(t)
	pe.invite("together")
	path := "/api/v1/habit-partners/" + partnersOf(pe.bob)[0]["id"].(string) + "/accept"
	mine := newHabit(pe.bob, map[string]any{"title": "Swim"})
	expect(t, pe.bob, "POST", path, map[string]any{"habit_id": pe.run}, 404, "not_found")
	resp, out := pe.bob.do("POST", path, map[string]any{"habit_id": mine})
	pe.bob.mustStatus(resp, 200, out)
	if p := partnersOf(pe.alice)[0]; p["habit"].(map[string]any)["title"] != "Swim" {
		t.Fatalf("alice sees %v", p)
	}
}

func TestHabitPartnerInviteRefusals(t *testing.T) {
	pe := newPartnerEnv(t)
	path := "/api/v1/habits/" + pe.run + "/partners"
	bob := map[string]any{"email": "bob@example.com", "mode": "watch"}
	expect(t, pe.alice, "POST", path, map[string]any{"email": "bob@example.com", "mode": "race"}, 400, "invalid_input")
	expect(t, pe.alice, "POST", path, map[string]any{"email": "nope", "mode": "watch"}, 400, "invalid_input")
	expect(t, pe.alice, "POST", path, map[string]any{"email": "Alice@example.com", "mode": "watch"}, 400, "invalid_input")
	expect(t, pe.alice, "POST", "/api/v1/habits/"+pe.task+"/partners", bob, 400, "not_a_habit")
	expect(t, pe.bob, "POST", path, map[string]any{"email": "carol@example.com", "mode": "watch"}, 404, "not_found")
	// An unknown address looks the same to the inviter.
	pe.invite("watch")
	resp, out := pe.alice.do("POST", path, map[string]any{"email": "nobody@example.com", "mode": "watch"})
	pe.alice.mustStatus(resp, 202, out)
	list := partnersOf(pe.alice)
	for _, p := range list {
		person := p["person"].(map[string]any)
		if p["status"] != "sent" || len(person) != 1 || person["email"] == nil {
			t.Fatalf("a sent invitation tells more than the address: %v", p)
		}
	}
	// Declining is not told; asking again asks nobody.
	resp, out = pe.bob.do("DELETE", "/api/v1/habit-partners/"+partnersOf(pe.bob)[0]["id"].(string), nil)
	pe.bob.mustStatus(resp, 200, out)
	pe.invite("watch")
	if len(partnersOf(pe.alice)) != len(list) || len(partnersOf(pe.bob)) != 0 {
		t.Fatal("a declined invitation shows")
	}
	// Five per habit.
	for _, n := range []string{"c", "d", "e"} {
		resp, out = pe.alice.do("POST", path, map[string]any{"email": n + "@example.com", "mode": "watch"})
		pe.alice.mustStatus(resp, 202, out)
	}
	expect(t, pe.alice, "POST", path, map[string]any{"email": "f@example.com", "mode": "watch"}, 409, "limit_reached")
	// An invitation expires.
	pe.alice.now.Freeze(time.Date(2026, 10, 27, 12, 0, 0, 0, time.Local))
	if n := len(partnersOf(pe.alice)); n != 0 {
		t.Fatalf("%d invitations after 15 days", n)
	}
	// A habit in a shared project.
	pe.share(pe.alice, "carol@example.com", "editor")
	shared := newHabit(pe.alice, map[string]any{"project_id": pe.project})
	expect(t, pe.alice, "POST", "/api/v1/habits/"+shared+"/partners", bob, 409, "habit_shared")
}

// What was shared stops being shown when it is no longer the person's alone to
// share, and follows the habit when its schedule changes.
func TestHabitPartnerViewEnds(t *testing.T) {
	pe := newPartnerEnv(t)
	pe.pair("watch")
	resp, out := pe.alice.do("PATCH", "/api/v1/tasks/"+pe.run, map[string]any{"habit": false})
	pe.alice.mustStatus(resp, 200, out)
	if p := partnersOf(pe.bob)[0]; p["habit"] != nil {
		t.Fatalf("no longer a habit, still shown: %v", p)
	}
	resp, out = pe.alice.do("PATCH", "/api/v1/tasks/"+pe.run, map[string]any{"habit": true})
	pe.alice.mustStatus(resp, 200, out)
	if p := partnersOf(pe.bob)[0]; p["habit"] == nil {
		t.Fatal("a habit again, not shown")
	}
	resp, out = pe.alice.do("DELETE", "/api/v1/tasks/"+pe.run, nil)
	if resp.StatusCode >= 300 {
		t.Fatalf("delete = %d %v", resp.StatusCode, out)
	}
	if p := partnersOf(pe.bob)[0]; p["habit"] != nil {
		t.Fatalf("deleted, still shown: %v", p)
	}
}

func TestHabitPartnerRoutesAuth(t *testing.T) {
	pe := newPartnerEnv(t)
	routes := [][2]string{{"GET", "/api/v1/habit-partners"}, {"POST", "/api/v1/habits/" + pe.run + "/partners"}, {"POST", "/api/v1/habit-partners/x/accept"},
		{"DELETE", "/api/v1/habit-partners/x"}, {"POST", "/api/v1/habit-partners/x/cheers"}, {"POST", "/api/v1/habit-partners/x/cheers/y/thanks"}}
	anon, token, full := newClientFor(pe.alice), pe.alice.bearerClient(), pe.alice.token("full")
	for _, rt := range routes {
		expect(t, anon, rt[0], rt[1], nil, 401, "unauthorized")
		resp, out := token.do(rt[0], rt[1], nil, bearer(full)...)
		if resp.StatusCode != 403 {
			t.Fatalf("token %v = %d %v", rt, resp.StatusCode, out)
		}
	}
	d := newDemoServer(t)
	for _, rt := range routes {
		expect(t, d.anonymous(), rt[0], rt[1], nil, 403, "demo_restricted")
	}
}

// Turning on encryption, on either side, or sharing the habit's project ends the view at once, before any row is rewritten.
func TestHabitPartnerEncryptionAndSharing(t *testing.T) {
	pe := newPartnerEnv(t)
	pe.run = newHabit(pe.alice, map[string]any{"project_id": pe.project})
	id := pe.pair("together")
	resp, out := pe.bob.do("POST", "/api/v1/habit-partners/"+id+"/cheers", map[string]any{"text": "Go!"})
	pe.bob.mustStatus(resp, 201, out)
	pe.share(pe.alice, "carol@example.com", "editor")
	if p := partnersOf(pe.bob)[0]; p["habit"] != nil {
		t.Fatalf("in a shared project, still shown: %v", p)
	}
	resp, out = pe.bob.do("PUT", "/api/v1/encryption/keys", keyRecord(1, 7))
	if resp.StatusCode >= 300 {
		t.Fatalf("enable encryption: %d %v", resp.StatusCode, out)
	}
	if p := partnersOf(pe.alice)[0]; p["habit"] != nil {
		t.Fatalf("encrypted, still shown: %v", p)
	}
	expect(t, pe.alice, "POST", "/api/v1/habit-partners/"+id+"/cheers", map[string]any{"text": "Go!"}, 409, "nothing_to_do")
	mine := newHabit(pe.alice, map[string]any{"title": "Swim"})
	resp, out = pe.alice.do("POST", "/api/v1/habits/"+mine+"/partners", map[string]any{"email": "bob@example.com", "mode": "together"})
	pe.alice.mustStatus(resp, 202, out)
	for _, p := range partnersOf(pe.bob) {
		if p["status"] == "received" {
			expect(t, pe.bob, "POST", "/api/v1/habit-partners/"+p["id"].(string)+"/accept", map[string]any{}, 409, "encryption_enabled")
			return
		}
	}
	t.Fatal("bob got no invitation")
}
