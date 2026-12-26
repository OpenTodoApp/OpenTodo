package httpapi

import (
	"fmt"
	"strings"
	"testing"
)

// A routine's address (OpenSpec change routine-webhook-trigger).
func TestRoutineHook(t *testing.T) {
	e := rulesEnv(t, nil)
	walk := e.create("/api/v1/tasks", map[string]any{"title": "Walk", "habit": true, "recurrence": "every day", "due": map[string]any{"date": "2026-01-01"}})
	steps := []any{map[string]any{"id": "a", "kind": "log_habit", "in": map[string]any{"habit": map[string]any{"literal": map[string]any{"task": walk}}, "state": map[string]any{"literal": "done"}}}}
	id := e.create("/api/v1/rules", map[string]any{"name": "Steps done", "trigger": map[string]any{"kind": "webhook"}, "enabled": true, "steps": steps})

	// No address yet; signed out, the routes are refused.
	resp, out := e.do("GET", "/api/v1/rules/"+id+"/hook", nil)
	e.mustStatus(resp, 200, out)
	if out["hook"] != nil {
		t.Fatalf("hook = %v", out)
	}
	anon := newClientAt(e, "10.0.0.20")
	for _, m := range []string{"GET", "POST", "DELETE"} {
		resp, out = anon.do(m, "/api/v1/rules/"+id+"/hook", nil)
		anon.mustStatus(resp, 401, out)
	}

	// Make it: the URL is shown once and only its hash is kept.
	resp, out = e.do("POST", "/api/v1/rules/"+id+"/hook", nil)
	e.mustStatus(resp, 201, out)
	url, _ := out["url"].(string)
	i := strings.Index(url, "/api/v1/hooks/oth_")
	if i < 0 {
		t.Fatalf("url = %q", url)
	}
	path := url[i:]
	secret := strings.TrimPrefix(path, "/api/v1/hooks/")
	var stored string
	if err := e.db.QueryRow(`SELECT hash FROM routine_hooks WHERE rule_id = ?`, id).Scan(&stored); err != nil || strings.Contains(stored, secret) {
		t.Fatalf("stored %q %v", stored, err)
	}

	// A call runs it as the maker, source webhook; the same key answers the first run.
	caller := newClientAt(e, "10.0.0.21")
	resp, out = caller.do("POST", path, map[string]any{"ignored": true}, "Idempotency-Key", "k1")
	caller.mustStatus(resp, 200, out)
	if out["outcome"] != "applied" || len(out) != 2 {
		t.Fatalf("call = %v", out)
	}
	run := out["run_id"]
	resp, out = caller.do("POST", path, nil, "Idempotency-Key", "k1")
	caller.mustStatus(resp, 200, out)
	if out["run_id"] != run {
		t.Fatalf("retry ran again: %v vs %v", out["run_id"], run)
	}
	resp, out = e.do("GET", "/api/v1/me/rules/runs?source=webhook", nil)
	e.mustStatus(resp, 200, out)
	if runs, _ := out["runs"].([]any); len(runs) != 1 {
		t.Fatalf("runs = %v", out)
	}
	resp, out = e.do("GET", "/api/v1/rules/"+id+"/hook", nil)
	e.mustStatus(resp, 200, out)
	if h, _ := out["hook"].(map[string]any); h == nil || h["last_used_at"] == nil {
		t.Fatalf("hook = %v", out)
	}

	// Off: 409 routine_off. A trigger of another kind: 404, and no new address.
	resp, out = e.do("PATCH", "/api/v1/rules/"+id, map[string]any{"enabled": false})
	e.mustStatus(resp, 200, out)
	resp, out = caller.do("POST", path, nil)
	if resp.StatusCode != 409 || errCode(out) != "routine_off" {
		t.Fatalf("off = %d %v", resp.StatusCode, out)
	}
	resp, out = e.do("PATCH", "/api/v1/rules/"+id, map[string]any{"enabled": true, "trigger": map[string]any{"kind": "manual"}})
	e.mustStatus(resp, 200, out)
	resp, out = caller.do("POST", path, nil)
	if resp.StatusCode != 404 || errCode(out) != "not_found" {
		t.Fatalf("manual = %d %v", resp.StatusCode, out)
	}
	resp, out = e.do("POST", "/api/v1/rules/"+id+"/hook", nil)
	if resp.StatusCode != 400 || errCode(out) != "not_webhook" {
		t.Fatalf("not webhook = %d %v", resp.StatusCode, out)
	}
	resp, out = e.do("PATCH", "/api/v1/rules/"+id, map[string]any{"trigger": map[string]any{"kind": "webhook"}})
	e.mustStatus(resp, 200, out)

	// The trigger change removed the address; a new one replaces the old one
	// at once; removing it stops it.
	resp, out = e.do("POST", "/api/v1/rules/"+id+"/hook", nil)
	e.mustStatus(resp, 201, out)
	prev := out["url"].(string)
	prev = prev[strings.Index(prev, "/api/v1/hooks/"):]
	resp, out = e.do("POST", "/api/v1/rules/"+id+"/hook", nil)
	e.mustStatus(resp, 201, out)
	next := out["url"].(string)
	next = next[strings.Index(next, "/api/v1/hooks/"):]
	for _, old := range []string{path, prev} {
		resp, out = caller.do("POST", old, nil)
		caller.mustStatus(resp, 404, out)
	}
	resp, out = caller.do("POST", next, nil)
	caller.mustStatus(resp, 200, out)
	resp, out = e.do("DELETE", "/api/v1/rules/"+id+"/hook", nil)
	e.mustStatus(resp, 204, out)
	resp, out = caller.do("POST", next, nil)
	caller.mustStatus(resp, 404, out)

	// Audited without the secret.
	resp, out = e.do("GET", "/api/v1/me/activity", nil)
	e.mustStatus(resp, 200, out)
	got := fmt.Sprint(out)
	for _, want := range []string{"routine_hook.created", "routine_hook.rotated", "routine_hook.removed"} {
		if !strings.Contains(got, want) {
			t.Fatalf("activity %s lacks %s", got, want)
		}
	}

	// Guessing: 10 misses a minute from one address, then even a right secret is refused.
	resp, out = e.do("POST", "/api/v1/rules/"+id+"/hook", nil)
	e.mustStatus(resp, 201, out)
	right := out["url"].(string)
	right = right[strings.Index(right, "/api/v1/hooks/"):]
	guess := newClientAt(e, "10.0.0.22")
	for i := range 10 {
		resp, out = guess.do("POST", "/api/v1/hooks/oth_guess", nil)
		if resp.StatusCode != 404 {
			t.Fatalf("guess %d = %d %v", i, resp.StatusCode, out)
		}
	}
	resp, out = guess.do("POST", right, nil)
	if resp.StatusCode != 429 {
		t.Fatalf("after guesses = %d %v", resp.StatusCode, out)
	}
	resp, out = caller.do("POST", right, nil, "Idempotency-Key", strings.Repeat("k", 65))
	caller.mustStatus(resp, 400, out)
}

func TestRoutineHookRefusedOnDemo(t *testing.T) {
	d := newDemoServer(t)
	e, _ := d.visitor()
	resp, out := e.do("POST", "/api/v1/hooks/oth_x", nil)
	if resp.StatusCode != 403 || errCode(out) != "demo_restricted" {
		t.Fatalf("demo = %d %v", resp.StatusCode, out)
	}
}
