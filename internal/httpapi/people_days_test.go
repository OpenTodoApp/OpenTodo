package httpapi

import (
	"strings"
	"testing"
)

// people-day-reminders D4: a reminder is a yearly task; setting it again moves
// it, and taking it off trashes the task.
func TestPersonReminders(t *testing.T) {
	e := ownerEnv(t)
	_, p := e.do("POST", "/api/v1/people", map[string]any{"name": "Marta [M] Ferri", "dates": []any{map[string]any{"kind": "birthday", "label": "", "date": "1986-01-05"}}})
	path := "/api/v1/people/" + p["id"].(string) + "/reminders"
	var task string
	for _, days := range []int{7, 0} {
		resp, body := e.do("PUT", path, map[string]any{"days_before": days})
		e.mustStatus(resp, 200, body)
		list := body["reminders"].([]any)
		if len(list) != 1 || list[0].(map[string]any)["days_before"] != float64(days) {
			t.Fatalf("%d days: %v", days, body)
		}
		task = list[0].(map[string]any)["task_id"].(string)
	}
	_, got := e.do("GET", "/api/v1/tasks/"+task, nil)
	if got["title"] != "Marta [M] Ferri\u2019s birthday" || got["recurrence"] != "every year" || !strings.HasSuffix(got["due"].(map[string]any)["date"].(string), "-01-05") || !strings.Contains(got["description"].(string), `\[M\]`) {
		t.Fatalf("task = %v", got)
	}
	for _, bad := range []map[string]any{{}, {"days_before": -1}, {"days_before": 61}, {"label": "Wedding", "days_before": 1}} {
		if resp, body := e.do("PUT", path, bad); resp.StatusCode != 400 {
			t.Errorf("%v = %d %v", bad, resp.StatusCode, body)
		}
	}
	if resp, body := e.do("DELETE", path, nil); resp.StatusCode != 200 || len(body["reminders"].([]any)) != 0 {
		t.Fatalf("delete = %d %v", resp.StatusCode, body)
	}
	if resp, _ := e.do("GET", "/api/v1/people/nobody/reminders", nil); resp.StatusCode != 404 {
		t.Errorf("nobody = %d", resp.StatusCode)
	}
}
