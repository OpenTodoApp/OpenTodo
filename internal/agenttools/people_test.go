package agenttools

import (
	"encoding/json"
	"errors"
	"strings"
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/persons"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

func codeOf(err error) string {
	if te, ok := errors.AsType[*ToolError](err); ok {
		return te.Code
	}
	return ""
}

func withPeople(c Caller) Caller {
	c.UserAllowsPeople = true
	return c
}

// people D8: the tools are neither listed nor callable until the user allows
// it, and never for an agent account or an encrypted one.
func TestPeopleToolsGate(t *testing.T) {
	f := newFixture(t)
	f.put("u1", "person", "p", map[string]any{"name": "Marco"})
	account, encrypted := withPeople(agent("u1")), withPeople(agent("u1"))
	account.IsAgentAccount, encrypted.Encrypted = true, true
	for name, c := range map[string]Caller{"off": agent("u1"), "agent account": account, "encrypted": encrypted} {
		for _, d := range f.reg.Definitions(c) {
			if peopleTools[d.Name] {
				t.Errorf("%s: %s is listed", name, d.Name)
			}
		}
		for tool := range peopleTools {
			if _, err := f.call(c, tool, map[string]any{"id": "p"}); codeOf(err) != DeniedPeople {
				t.Errorf("%s: %s = %v", name, tool, err)
			}
		}
	}
	listed := 0
	for _, d := range f.reg.Definitions(withPeople(agent("u1"))) {
		if peopleTools[d.Name] {
			listed++
		}
	}
	if listed != len(peopleTools) {
		t.Fatalf("%d of %d tools listed", listed, len(peopleTools))
	}
	// A read token reads people and changes none.
	read := withPeople(Caller{UserID: "u1", TokenID: "r", Scope: "read", OwnerAllowsWrites: true, UserAllowsWrites: true})
	if out := f.mustCall(read, "list_people", nil); len(out["people"].([]personOut)) != 1 {
		t.Fatalf("list = %v", out)
	}
	if _, err := f.call(read, "create_person", map[string]any{"name": "Ines"}); codeOf(err) != DeniedByScope {
		t.Fatalf("read token created a person: %v", err)
	}
}

// Somebody else's person and a private one are not there, in any tool.
func TestPeopleToolsHidePrivate(t *testing.T) {
	f := newFixture(t)
	c := withPeople(agent("u1"))
	f.put("u1", "person", "secret", map[string]any{"name": "Marta", "private": true, "remember": "a secret"})
	f.put("u2", "person", "theirs", map[string]any{"name": "Yusuf"})
	f.task("u1", "t", "Quote", map[string]any{"waiting_on": "Marta"})
	out := f.mustCall(c, "list_people", map[string]any{"query": "mar"})
	if len(out["people"].([]personOut)) != 0 || out["total"] != 0 {
		t.Fatalf("list = %v", out)
	}
	for _, id := range []string{"secret", "theirs", "nobody"} {
		for tool, a := range map[string]map[string]any{"get_person": {"id": id}, "update_person": {"id": id, "about": "x"}, "link_task_to_person": {"task_id": "t", "person_id": id, "group": "talk"}} {
			if _, err := f.call(c, tool, a); codeOf(err) != "not_found" || strings.Contains(err.Error(), "secret ") {
				t.Errorf("%s %s = %v", tool, id, err)
			}
		}
	}
}

func TestPeopleToolsWrite(t *testing.T) {
	f := newFixture(t)
	c := withPeople(agent("u1"))
	made := f.mustCall(c, "create_person", map[string]any{"name": " Marco ", "ways": []any{map[string]any{"kind": "phone", "value": "+49 30 5550 142"}}, "client_request_id": "1"})
	id := made["results"].([]map[string]any)[0]["id"].(string)
	again := f.mustCall(c, "create_person", map[string]any{"name": "marco"})["results"].([]map[string]any)[0]
	if again["id"] != id || again["status"] != "exists" {
		t.Fatalf("again = %v", again)
	}
	f.mustCall(c, "update_person", map[string]any{"id": id, "remember": "Allergic to nuts"})
	f.task("u1", "quote", "Boiler quote", map[string]any{"assignee_id": "u1"})
	open := func() (waiting, talk, about int) {
		got := f.mustCall(c, "get_person", map[string]any{"id": id})
		p := got["person"].(personOut)
		return p.Open["waiting"], p.Open["talk"], p.Open["about"]
	}
	for _, step := range []struct {
		group                string
		waiting, talk, about int
	}{{"waiting", 1, 0, 0}, {"talk", 0, 1, 0}, {"about", 0, 0, 1}, {"waiting", 1, 0, 0}, {"none", 0, 0, 0}, {"none", 0, 0, 0}} {
		f.mustCall(c, "link_task_to_person", map[string]any{"task_id": "quote", "person_id": id, "group": step.group})
		if w, k, a := open(); w != step.waiting || k != step.talk || a != step.about {
			t.Fatalf("%s: %d %d %d", step.group, w, k, a)
		}
	}
	f.mustCall(c, "link_task_to_person", map[string]any{"task_id": "quote", "person_id": id, "group": "waiting"})
	task, err := f.sync.Get(t.Context(), "u1", "task", "quote")
	if err != nil || task.String("waiting_on") != "Marco" || task.String("waiting_since") != "2026-10-12" || task.String("assignee_id") != "" {
		raw, _ := json.Marshal(task)
		t.Fatalf("task = %s, %v", raw, err)
	}
	for _, bad := range []map[string]any{{"name": ""}, {"name": "X", "ways": []any{map[string]any{"kind": "fax", "value": "1"}}}, {"name": "X", "private": true}} {
		if _, err := f.call(c, "create_person", bad); !isArgErr(err) {
			t.Errorf("%v = %v", bad, err)
		}
	}
}

// A task in a project kept away from assistants, or that is only viewed, stays out.
func TestPeopleToolsRespectTasks(t *testing.T) {
	f := newFixture(t)
	c := withPeople(agent("u1"))
	f.put("u1", "person", "p", map[string]any{"name": "Marco"})
	f.task("u2", "other", "Not yours", nil)
	if _, err := f.call(c, "link_task_to_person", map[string]any{"task_id": "other", "person_id": "p", "group": "talk"}); codeOf(err) != "not_found" {
		t.Fatalf("another user's task: %v", err)
	}
}

// A retried create_person writes nothing on the person its first call made once
// the user hid or deleted them.
func TestCreatePersonRetry(t *testing.T) {
	for _, gone := range []map[string]any{{"private": true}, {"deleted_at": 5}} {
		f := newFixture(t)
		c := withPeople(agent("u1"))
		a := map[string]any{"name": "Marco", "client_request_id": "1"}
		id := f.mustCall(c, "create_person", a)["results"].([]map[string]any)[0]["id"].(string)
		f.later()
		f.put("u1", "person", id, gone)
		n := f.opsOn("person")
		if _, err := f.call(c, "create_person", a); codeOf(err) != "not_found" || f.opsOn("person") != n {
			t.Errorf("%v: %v, %d ops then %d", gone, err, n, f.opsOn("person"))
		}
	}
}

// On an encrypted account the server never writes whom a task waits on, though
// this person's name has not been encrypted yet.
func TestPlanPersonLinkEncrypted(t *testing.T) {
	f := newFixture(t)
	f.put("u1", "person", "p", map[string]any{"name": "Marco"})
	f.task("u1", "t", "Quote", nil)
	if _, err := f.reg.PlanPersonLink(t.Context(), "u1", "p", "t", "waiting", true); codeOf(err) != "encryption_enabled" {
		t.Fatalf("waiting = %v", err)
	}
	if cs, err := f.reg.PlanPersonLink(t.Context(), "u1", "p", "t", "talk", true); err != nil || len(cs) != 1 {
		t.Fatalf("talk = %v, %v", cs, err)
	}
}

// people-smart D4: a circle that fills itself comes with who the assistant may
// see in it, and is not there when that is nobody.
func TestSmartCirclesForAssistant(t *testing.T) {
	f := newFixture(t)
	c := withPeople(agent("u1"))
	f.put("u1", "circle", "berlin", map[string]any{"name": "In Berlin", "rule": `{"place":"Berlin"}`})
	f.put("u1", "circle", "oslo", map[string]any{"name": "Oslo secret", "rule": `{"place":"Oslo"}`})
	f.put("u1", "person", "mum", map[string]any{"name": "Mum", "lives_in": "berlin", "circle_ids": []string{"oslo"}})
	f.put("u1", "person", "hidden", map[string]any{"name": "Marta", "private": true, "lives_in": "Berlin"})
	f.put("u1", "person", "north", map[string]any{"name": "Nils", "private": true, "lives_in": "Oslo"})
	raw, _ := json.Marshal(f.mustCall(c, "list_people", nil))
	if got := string(raw); !strings.Contains(got, `"person_ids":["mum"]`) || !strings.Contains(got, `"rule":{"place":"Berlin"}`) || strings.Contains(got, "ecret") || strings.Contains(got, "hidden") {
		t.Fatalf("circles = %s", got)
	}
	if _, err := f.call(c, "update_person", map[string]any{"id": "mum", "circle_ids": []string{"berlin"}}); err == nil {
		t.Error("somebody was put in a circle that fills itself")
	}
}

// people-in-touch D3: the assistant reads and writes the days, circles and gift
// ideas of the people it may see, and a circle of hidden people is not there.
func TestPeopleToolsTouch(t *testing.T) {
	f := newFixture(t)
	c := withPeople(agent("u1"))
	f.put("u1", "circle", "family", map[string]any{"name": "Family", "every": 7, "position": 1})
	f.put("u1", "circle", "secret", map[string]any{"name": "Secret", "every": 1, "position": 2})
	f.put("u2", "circle", "theirs", map[string]any{"name": "Theirs"})
	f.put("u1", "person", "mum", map[string]any{"name": "Mum", "circle_ids": []string{"family"}, "heard_on": "2026-10-01", "dates": []any{map[string]any{"kind": "birthday", "label": "", "date": "1956-10-20"}}})
	f.put("u1", "person", "hidden", map[string]any{"name": "Marta", "private": true, "circle_ids": []string{"secret", "family"}, "heard_on": "2020-01-01"})
	f.put("u1", "person", "tom", map[string]any{"name": "Tom"})
	out := f.mustCall(c, "list_people", map[string]any{"to_hear_from": true})
	raw, _ := json.Marshal(out)
	if got := out["people"].([]personOut); len(got) != 1 || got[0].ID != "mum" || !got[0].Due || got[0].Untrusted.Dates[0].Years != 70 || *got[0].Untrusted.Dates[0].Days != 8 {
		t.Fatalf("due = %s", raw)
	}
	if strings.Contains(string(raw), "ecret") || !strings.Contains(string(raw), "Family") {
		t.Fatalf("circles = %s", raw)
	}
	// Nor once the hidden person is deleted or taken out: an empty circle is not listed.
	f.put("u1", "circle", "empty", map[string]any{"name": "Empty secret"})
	f.put("u1", "person", "gone", map[string]any{"name": "Gone", "private": true, "circle_ids": []string{"empty"}, "deleted_at": 1})
	if raw, _ := json.Marshal(f.mustCall(c, "list_people", nil)); strings.Contains(string(raw), "ecret") {
		t.Fatalf("empty circle = %s", raw)
	}
	for _, circle := range []string{"secret", "empty", "theirs", "none"} {
		for tool, a := range map[string]map[string]any{"update_person": {"id": "tom"}, "create_person": {"name": "New"}} {
			a["circle_ids"] = []string{circle}
			if _, err := f.call(c, tool, a); codeOf(err) != "not_found" {
				t.Errorf("%s %s = %v", tool, circle, err)
			}
		}
	}
	for field, bad := range map[string]any{"heard_on": "2027-01-01", "dates": []any{map[string]any{"kind": "other", "date": "--01-05"}}, "circle_ids": "family", "every_days": 1.5, "quiet_until": "soon"} {
		if _, err := f.call(c, "update_person", map[string]any{"id": "tom", field: bad}); !isArgErr(err) {
			t.Errorf("%s = %v", field, err)
		}
	}
	f.mustCall(c, "update_person", map[string]any{"id": "tom", "circle_ids": []string{"family"}, "heard_on": "2026-10-11", "gifts": "A ticket", "dates": []any{map[string]any{"kind": "other", "label": "Wedding", "date": "--06-10"}}})
	got := f.mustCall(c, "get_person", map[string]any{"id": "tom"})["person"].(personOut)
	if got.Due || *got.HeardOn != "2026-10-11" || got.Circles[0] != "family" || got.Untrusted.Gifts != "A ticket" || got.Untrusted.Dates[0].Next != "2027-06-10" {
		t.Fatalf("tom = %+v", got)
	}
	if got.Every != 7 {
		t.Fatalf("as their circles = %v", got.Every)
	}
	// people-rhythm: a rhythm of their own, and a pause.
	f.mustCall(c, "update_person", map[string]any{"id": "mum", "every_days": 5, "quiet_until": "2026-12-01"})
	mum := f.mustCall(c, "get_person", map[string]any{"id": "mum"})["person"].(personOut)
	if mum.Due || mum.Every != 5 || mum.Quiet != "2026-12-01" {
		t.Fatalf("paused = %+v", mum)
	}
	f.mustCall(c, "update_person", map[string]any{"id": "mum", "quiet_until": nil, "every_days": nil})
	if mum = f.mustCall(c, "get_person", map[string]any{"id": "mum"})["person"].(personOut); !mum.Due || mum.Every != 7 || mum.Quiet != "" {
		t.Fatalf("no longer paused = %+v", mum)
	}
	// people-day-reminders: one yearly task per day, whose reminder a second call moves.
	for _, days := range []int{7, 1} {
		f.mustCall(c, "update_person", map[string]any{"id": "tom", "remind": map[string]any{"label": "Wedding", "days_before": days}})
	}
	made := f.mustCall(c, "list_tasks", map[string]any{"query": "Wedding"})
	if b, _ := json.Marshal(made); strings.Count(string(b), "Tom: Wedding") != 1 || !strings.Contains(string(b), "2027-06-10") {
		t.Fatalf("tasks = %s", b)
	}
	if _, err := f.call(c, "update_person", map[string]any{"id": "tom", "remind": map[string]any{"days_before": 7}}); !isArgErr(err) {
		t.Errorf("reminded of no birthday: %v", err)
	}
	// people-archive: who has died keeps the days, which no longer come round; who is archived is in no list.
	f.mustCall(c, "update_person", map[string]any{"id": "mum", "died_on": "2021"})
	if mum = f.mustCall(c, "get_person", map[string]any{"id": "mum"})["person"].(personOut); mum.Due || mum.Untrusted.Died != "2021" || mum.Untrusted.Dates[0].Days != nil || mum.Untrusted.Dates[0].Date != "1956-10-20" {
		t.Fatalf("dead = %+v", mum)
	}
	f.mustCall(c, "update_person", map[string]any{"id": "mum", "archived": true})
	for archived, want := range map[bool]string{true: "mum", false: "tom"} {
		if got := f.mustCall(c, "list_people", map[string]any{"archived": archived})["people"].([]personOut); len(got) != 1 || got[0].ID != want {
			t.Errorf("archived %v = %+v", archived, got)
		}
	}
	if _, err := f.call(c, "update_person", map[string]any{"id": "mum", "died_on": "once"}); !isArgErr(err) {
		t.Errorf("died once = %v", err)
	}
	f.mustCall(c, "update_person", map[string]any{"id": "tom", "heard_on": nil})
	if got := f.mustCall(c, "get_person", map[string]any{"id": "tom"})["person"].(personOut); got.HeardOn != nil {
		t.Fatalf("cleared = %v", *got.HeardOn)
	}
}

// people-orbit D4: a tie with a hidden person is in no answer, from either side.
func TestPeopleToolsTies(t *testing.T) {
	f := newFixture(t)
	c := withPeople(agent("u1"))
	f.put("u1", "person", "marta", map[string]any{"name": "Marta"})
	f.put("u1", "person", "tom", map[string]any{"name": "Tom"})
	f.put("u1", "person", "hidden", map[string]any{"name": "Paolo", "private": true})
	f.put("u1", "person_tie", "t1", map[string]any{"person_id": "marta", "other_id": "hidden", "kind": "sibling"})
	f.mustCall(c, "tie_people", map[string]any{"person_id": "marta", "other_id": "tom", "kind": "manager"})
	f.mustCall(c, "update_person", map[string]any{"id": "tom", "lives_in": "Lisbon", "timezone": "Europe/Lisbon", "details": []any{map[string]any{"label": "Coffee", "value": "Black"}}})
	out := f.mustCall(c, "get_person", map[string]any{"id": "marta"})
	raw, _ := json.Marshal(out)
	if got := out["person"].(personOut).Untrusted.Ties; len(got) != 1 || got[0] != (tieOut{"tom", "Tom", "manager"}) || strings.Contains(string(raw), "Paolo") {
		t.Fatalf("marta = %s", raw)
	}
	tom := f.mustCall(c, "get_person", map[string]any{"id": "tom"})["person"].(personOut)
	if tom.Untrusted.Ties[0].Kind != "report" || tom.Untrusted.LivesIn != "Lisbon" || tom.Timezone != "Europe/Lisbon" || len(tom.Untrusted.Details) != 1 {
		t.Fatalf("tom = %+v", tom)
	}
	for _, a := range []map[string]any{{"person_id": "marta", "other_id": "hidden"}, {"person_id": "hidden", "other_id": "marta"}, {"person_id": "marta", "other_id": "none"}} {
		a["kind"] = "friend"
		if _, err := f.call(c, "tie_people", a); codeOf(err) != "not_found" {
			t.Errorf("%v = %v", a, err)
		}
	}
	if _, err := f.call(c, "tie_people", map[string]any{"person_id": "tom", "other_id": "tom", "kind": "friend"}); !isArgErr(err) {
		t.Errorf("herself = %v", err)
	}
	if _, err := f.call(c, "update_person", map[string]any{"id": "tom", "timezone": "Lisbon"}); !isArgErr(err) {
		t.Errorf("zone = %v", err)
	}
	f.mustCall(c, "tie_people", map[string]any{"person_id": "tom", "other_id": "marta", "kind": ""})
	if got := f.mustCall(c, "get_person", map[string]any{"id": "marta"})["person"].(personOut); len(got.Untrusted.Ties) != 0 {
		t.Fatalf("untied = %+v", got.Untrusted.Ties)
	}
}

// people-merge D5: two people become one, hidden people stay out, and a note's
// link to the one who is gone leads to the one who stays.
func TestPeopleToolsMerge(t *testing.T) {
	f := newFixture(t)
	c := withPeople(agent("u1"))
	f.put("u1", "person", "marta", map[string]any{"name": "Marta Ferri", "created_at": 1})
	f.put("u1", "person", "twin", map[string]any{"name": "marta ferri", "about": "Potter", "created_at": 2})
	f.put("u1", "person", "hidden", map[string]any{"name": "Marta Ferri", "private": true, "created_at": 3})
	f.put("u1", "note", "n1", map[string]any{"title": "Studio", "description": "Ask [Marta](?person=twin)", "created_at": 1})
	pairs := f.mustCall(c, "list_people", map[string]any{"maybe_same": true})["maybe_same"].([]samePair)
	if len(pairs) != 1 || pairs[0].People[0].ID != "marta" || pairs[0].People[1].ID != "twin" {
		t.Fatalf("pairs = %+v", pairs)
	}
	for _, a := range []map[string]any{{"keep_id": "marta", "other_id": "hidden"}, {"keep_id": "none", "other_id": "marta"}} {
		if _, err := f.call(c, "merge_people", a); codeOf(err) != "not_found" {
			t.Errorf("%v = %v", a, err)
		}
	}
	if _, err := f.call(c, "merge_people", map[string]any{"keep_id": "marta", "other_id": "marta"}); !isArgErr(err) {
		t.Errorf("herself = %v", err)
	}
	f.mustCall(c, "merge_people", map[string]any{"keep_id": "marta", "other_id": "twin"})
	out := f.mustCall(c, "get_person", map[string]any{"id": "twin"})
	if p := out["person"].(personOut); p.ID != "marta" || p.Untrusted.About != "Potter" {
		t.Fatalf("merged = %+v", p)
	}
	if from := out["linked_from"].([]linkedFromOut); len(from) != 1 || from[0].ID != "n1" {
		t.Fatalf("notes = %+v", from)
	}
}

// people-history D4: a day in touch is noted once, joins the history, and a
// hidden person's is in no answer and cannot be written or undone.
func TestPeopleToolsHistory(t *testing.T) {
	f := newFixture(t)
	c := withPeople(agent("u1"))
	f.put("u1", "person", "marta", map[string]any{"name": "Marta", "heard_on": "2020-01-01"})
	f.put("u1", "person", "hidden", map[string]any{"name": "Paolo", "private": true})
	note := map[string]any{"person_id": "marta", "on": "2020-02-01", "how": "call", "what": "The boiler"}
	f.mustCall(c, "note_in_touch", note)
	f.mustCall(c, "note_in_touch", note)
	got := f.mustCall(c, "get_person", map[string]any{"id": "marta"})["person"].(personOut)
	if h := got.Untrusted.History; *got.HeardOn != "2020-02-01" || len(h) != 2 || h[0].How != "call" || h[0].What != "The boiler" || h[1].On != "2020-01-01" {
		t.Fatalf("history = %+v, heard on %s", h, *got.HeardOn)
	}
	if _, err := f.call(c, "note_in_touch", map[string]any{"person_id": "hidden"}); codeOf(err) != "not_found" {
		t.Errorf("hidden = %v", err)
	}
	for _, a := range []map[string]any{{"on": "2999-01-01"}, {"on": "soon"}, {"how": "fax"}, {"what": "a\nb"}, {"about": "x"}} {
		a["person_id"] = "marta"
		if _, err := f.call(c, "note_in_touch", a); !isArgErr(err) {
			t.Errorf("%v = %v", a, err)
		}
	}
	b := persons.New([]opsync.Entity{{"id": raw("marta"), "name": raw("Marta")}, {"id": raw("hidden"), "name": raw("Paolo"), "private": raw(true)}}, nil)
	for person, want := range map[string]bool{"marta": true, "hidden": false} {
		if got := undoShown(c, b, "person_touch", opsync.Entity{"id": raw("x"), "person_id": raw(person)}); got != want {
			t.Errorf("undo of a day with %s = %v", person, got)
		}
	}
}

// person-pictures D5: a person's photo and cover never reach an AI app.
func TestPeopleToolsLeavePicturesOut(t *testing.T) {
	f := newFixture(t)
	c := withPeople(agent("u1"))
	f.put("u1", "person", "p", map[string]any{"name": "Marta", "photo": "data:image/jpeg;base64,/9j/4AAQ", "cover": "data:image/webp;base64,UklGRg=="})
	for tool, a := range map[string]map[string]any{"list_people": nil, "get_person": {"id": "p"}} {
		out, err := json.Marshal(f.mustCall(c, tool, a))
		if err != nil || strings.Contains(string(out), "data:image") || strings.Contains(string(out), "photo") || strings.Contains(string(out), "cover") {
			t.Errorf("%s = %s (%v)", tool, out, err)
		}
	}
}
