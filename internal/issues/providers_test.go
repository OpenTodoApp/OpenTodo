package issues

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"testing"
	"time"
)

// The providers added by issue-providers, each against an in-process fake of
// its API: the account check, the mapping of open and done items, labels and
// paging. Every fake answers only the requests the client should make.

func route(t *testing.T, routes map[string]func(w http.ResponseWriter, r *http.Request)) http.Handler {
	t.Helper()
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h, ok := routes[r.Method+" "+r.URL.Path]
		if !ok {
			t.Errorf("unexpected request %s %s", r.Method, r.URL)
			http.NotFound(w, r)
			return
		}
		h(w, r)
	})
}

func jsonOK(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(v)
}

func newProvider(t *testing.T, provider, token string, h http.Handler) Provider {
	t.Helper()
	p, srv := testProvider(t, provider, h)
	_ = p
	q, err := NewProvider(NewHTTPClient(allow), provider, srv.URL, token, "test")
	if err != nil {
		t.Fatal(err)
	}
	return q
}

func keys(p *Page) string {
	var out []string
	for _, is := range p.Issues {
		out = append(out, is.Key+":"+is.State)
	}
	return strings.Join(out, ",")
}

func TestProviderRegistry(t *testing.T) {
	for _, c := range []struct{ provider, host, want string }{
		{Gitea, "https://codeberg.org", "https://codeberg.org/api/v1"},
		{OpenProject, "https://op.example.com/", "https://op.example.com/api/v3"},
		{Jira, "https://acme.atlassian.net", "https://acme.atlassian.net"},
		{Linear, "https://linear.app", "https://api.linear.app"},
		{Trello, "https://trello.com", "https://api.trello.com"},
		{ClickUp, "https://app.clickup.com", "https://api.clickup.com"},
		{AzureDevOps, "https://dev.azure.com/acme", "https://dev.azure.com/acme"},
	} {
		if got := APIBase(c.provider, c.host); got != c.want {
			t.Errorf("APIBase(%s, %s) = %s, want %s", c.provider, c.host, got, c.want)
		}
	}
	for _, c := range []struct {
		provider, repo string
		ok             bool
	}{
		{Gitea, "acme/web", true}, {Gitea, "web", false},
		{Jira, "WEB", true}, {Jira, "acme/web", false},
		{Linear, "ENG", true}, {Deck, "12", true}, {Deck, "x", false},
		{Redmine, "my-project", true}, {AzureDevOps, "Fabrikam Fiber", true}, {AzureDevOps, "a/b", false},
		{ClickUp, "901234", true}, {ClickUp, "abc", false},
	} {
		if err := CheckRepository(c.provider, c.repo); (err == nil) != c.ok {
			t.Errorf("CheckRepository(%s, %q) = %v", c.provider, c.repo, err)
		}
	}
	for _, c := range []struct {
		provider, token string
		ok              bool
	}{{Trello, "key:tok", true}, {Trello, "tok", false}, {Deck, "me:app-pass", true}, {Deck, "pass", false}, {Jira, "pat", true}, {Linear, "lin_api_x", true}} {
		if err := CheckToken(c.provider, c.token); (err == nil) != c.ok {
			t.Errorf("CheckToken(%s, %q) = %v", c.provider, c.token, err)
		}
	}
	if err := (Filter{Scope: ScopeAssigned, Labels: []string{"bug"}}).Validate(Redmine); err == nil {
		t.Error("Redmine accepted a label filter")
	}
	if FixedHost(Linear) == "" || FixedHost(Jira) != "" || HasLabels(OpenProject) || !HasLabels(Trello) {
		t.Error("registry flags")
	}
}

func TestGiteaAccountAndList(t *testing.T) {
	p := newProvider(t, Gitea, "tok", route(t, map[string]func(http.ResponseWriter, *http.Request){
		"GET /api/v1/user": func(w http.ResponseWriter, r *http.Request) {
			if r.Header.Get("Authorization") != "token tok" {
				w.WriteHeader(http.StatusUnauthorized)
				return
			}
			jsonOK(w, map[string]any{"login": "ada"})
		},
		"GET /api/v1/repos/issues/search": func(w http.ResponseWriter, r *http.Request) {
			if r.URL.Query().Get("assigned") != "true" || r.URL.Query().Get("type") != "issues" {
				t.Errorf("query %s", r.URL.RawQuery)
			}
			jsonOK(w, []map[string]any{
				{"number": 3, "title": "Fix", "body": "b", "html_url": "https://codeberg.org/acme/web/issues/3", "state": "open", "updated_at": "2026-12-01T10:00:00Z",
					"repository": map[string]any{"full_name": "acme/web"}, "labels": []map[string]any{{"name": "bug"}}},
				{"number": 4, "title": "PR", "state": "open", "pull_request": map[string]any{"merged": false}, "repository": map[string]any{"full_name": "acme/web"}},
				{"number": 5, "title": "Done", "state": "closed", "closed_at": "2026-12-02T10:00:00Z", "repository": map[string]any{"full_name": "acme/api"}},
			})
		},
		"GET /api/v1/repos/acme/web/issues": func(w http.ResponseWriter, r *http.Request) {
			if r.URL.Query().Get("assigned_by") != "ada" {
				t.Errorf("query %s", r.URL.RawQuery)
			}
			jsonOK(w, []map[string]any{})
		},
	}))
	acc, err := p.Account(context.Background())
	if err != nil || acc.Login != "ada" || !acc.CanReadIssues {
		t.Fatalf("account %+v %v", acc, err)
	}
	pg, err := p.List(context.Background(), Request{All: true})
	if err != nil || keys(pg) != "acme/web#3:open,acme/api#5:closed" || pg.Issues[0].Labels[0] != "bug" || pg.Issues[1].ClosedAt == 0 || pg.More {
		t.Fatalf("page %+v %v", pg, err)
	}
	if _, err := p.List(context.Background(), Request{Repo: "acme/web", Login: "ada"}); err != nil {
		t.Fatal(err)
	}
}

func TestJiraCloudWalksCursorPages(t *testing.T) {
	var jqls []string
	p := newProvider(t, Jira, "me@acme.test:api-token", route(t, map[string]func(http.ResponseWriter, *http.Request){
		"GET /rest/api/2/myself": func(w http.ResponseWriter, r *http.Request) {
			want := "Basic " + base64.StdEncoding.EncodeToString([]byte("me@acme.test:api-token"))
			if r.Header.Get("Authorization") != want {
				w.WriteHeader(http.StatusUnauthorized)
				return
			}
			jsonOK(w, map[string]any{"accountId": "a1", "emailAddress": "me@acme.test"})
		},
		"GET /rest/api/2/search": func(w http.ResponseWriter, r *http.Request) {
			// Data Center's paging; the fake host is not *.atlassian.net.
			jqls = append(jqls, r.URL.Query().Get("jql"))
			start := r.URL.Query().Get("startAt")
			issue := func(key, cat string) map[string]any {
				return map[string]any{"key": key, "fields": map[string]any{"summary": key, "description": "d", "updated": "2026-12-01T10:00:00.000+0000",
					"labels": []string{"x"}, "status": map[string]any{"statusCategory": map[string]any{"key": cat}}}}
			}
			if start == "0" {
				list := make([]map[string]any, PerPage)
				for i := range list {
					list[i] = issue(fmt.Sprintf("WEB-%d", i+1), "indeterminate")
				}
				jsonOK(w, map[string]any{"startAt": 0, "total": PerPage + 1, "issues": list})
				return
			}
			jsonOK(w, map[string]any{"startAt": PerPage, "total": PerPage + 1, "issues": []any{issue("WEB-999", "done")}})
		},
	}))
	acc, err := p.Account(context.Background())
	if err != nil || acc.Login != "me@acme.test" || !acc.CanReadIssues {
		t.Fatalf("account %+v %v", acc, err)
	}
	pg, err := p.List(context.Background(), Request{Page: 1, Repo: "WEB", Labels: []string{`a"b`}})
	if err != nil || len(pg.Issues) != PerPage || !pg.More || pg.Issues[0].URL == "" || pg.Issues[0].UpdatedAt == 0 {
		t.Fatalf("page 1 %d %v %v", len(pg.Issues), pg.More, err)
	}
	pg, err = p.List(context.Background(), Request{Page: 2, All: true, Since: time.Now().Add(-time.Hour).UnixMilli()})
	if err != nil || keys(pg) != "WEB-999:closed" || pg.More {
		t.Fatalf("page 2 %+v %v", pg, err)
	}
	last := jqls[len(jqls)-1]
	if !strings.Contains(jqls[1], `project = "WEB"`) || !strings.Contains(jqls[1], `labels = "a\"b"`) || !strings.Contains(jqls[1], "statusCategory != Done") ||
		strings.Contains(last, "statusCategory") || !strings.Contains(last, `updated >= "-6`) {
		t.Fatalf("jql %q", jqls)
	}
}

func TestCursorsWalkToAnUnknownPage(t *testing.T) {
	c := newCursors()
	var calls []string
	fetch := func(token string) (string, error) {
		calls = append(calls, token)
		next := map[string]string{"": "t2", "t2": "t3", "t3": ""}[token]
		return next, nil
	}
	more, err := c.page("k", 3, fetch, fetch)
	if err != nil || more || strings.Join(calls, ",") != ",t2,t3" {
		t.Fatalf("more %v calls %q", more, calls)
	}
	calls = nil
	if more, _ := c.page("k", 2, fetch, fetch); !more || strings.Join(calls, ",") != "t2" {
		t.Fatalf("known page re-walked: %q", calls)
	}
}

func TestLinearListAndAuthError(t *testing.T) {
	var bodies []string
	p := newProvider(t, Linear, "lin_api_k", route(t, map[string]func(http.ResponseWriter, *http.Request){
		"POST /graphql": func(w http.ResponseWriter, r *http.Request) {
			b, _ := io.ReadAll(r.Body)
			bodies = append(bodies, string(b))
			if r.Header.Get("Authorization") != "lin_api_k" {
				jsonOK(w, map[string]any{"errors": []map[string]any{{"message": "no", "extensions": map[string]any{"code": "AUTHENTICATION_ERROR"}}}})
				return
			}
			if strings.Contains(string(b), "viewer{name email}") {
				jsonOK(w, map[string]any{"data": map[string]any{"viewer": map[string]any{"name": "Ada", "email": "ada@acme.test"}}})
				return
			}
			jsonOK(w, map[string]any{"data": map[string]any{"viewer": map[string]any{"assignedIssues": map[string]any{
				"nodes": []map[string]any{
					{"identifier": "ENG-1", "title": "One", "url": "https://linear.app/acme/issue/ENG-1", "updatedAt": "2026-12-01T10:00:00.000Z", "state": map[string]any{"type": "started"},
						"labels": map[string]any{"nodes": []map[string]any{{"name": "Bug"}}}},
					{"identifier": "ENG-2", "title": "Two", "updatedAt": "2026-12-01T11:00:00.000Z", "completedAt": "2026-12-01T11:00:00.000Z", "state": map[string]any{"type": "completed"}},
				},
				"pageInfo": map[string]any{"hasNextPage": false, "endCursor": "c"},
			}}}})
		},
	}))
	acc, err := p.Account(context.Background())
	if err != nil || acc.Login != "ada@acme.test" {
		t.Fatalf("account %+v %v", acc, err)
	}
	pg, err := p.List(context.Background(), Request{Repo: "ENG", All: true})
	if err != nil || keys(pg) != "ENG-1:open,ENG-2:closed" || pg.Issues[0].Labels[0] != "Bug" || pg.Issues[1].ClosedAt == 0 {
		t.Fatalf("page %+v %v", pg, err)
	}
	if !strings.Contains(bodies[1], `"key":{"eq":"ENG"}`) || strings.Contains(bodies[1], "nin") {
		t.Fatalf("filter %s", bodies[1])
	}
	bad := newProvider(t, Linear, "wrong", route(t, map[string]func(http.ResponseWriter, *http.Request){"POST /graphql": func(w http.ResponseWriter, r *http.Request) {
		jsonOK(w, map[string]any{"errors": []map[string]any{{"message": "no", "extensions": map[string]any{"code": "AUTHENTICATION_ERROR"}}}})
	}}))
	if _, err := bad.Account(context.Background()); reasonOf(err) != ReasonUnauthorized {
		t.Fatalf("err %v", err)
	}
}

func TestTrelloCardsAssignedAndDone(t *testing.T) {
	now := time.Date(2026, 12, 1, 12, 0, 0, 0, time.UTC)
	card := func(short string, closed, due bool, members []string, at time.Time) map[string]any {
		return map[string]any{"name": short, "desc": "d", "url": "https://trello.com/c/" + short, "shortLink": short, "closed": closed, "dueComplete": due,
			"dateLastActivity": at.Format(time.RFC3339), "idMembers": members, "labels": []map[string]any{{"name": "Urgent"}, {"name": ""}}}
	}
	p := newProvider(t, Trello, "key:tok", route(t, map[string]func(http.ResponseWriter, *http.Request){
		"GET /1/members/me": func(w http.ResponseWriter, r *http.Request) {
			if !strings.Contains(r.Header.Get("Authorization"), `oauth_consumer_key="key", oauth_token="tok"`) {
				w.WriteHeader(http.StatusUnauthorized)
				return
			}
			jsonOK(w, map[string]any{"id": "m1", "username": "ada"})
		},
		"GET /1/members/me/cards": func(w http.ResponseWriter, r *http.Request) {
			jsonOK(w, []any{card("a", false, false, []string{"m1"}, now), card("b", false, true, []string{"m1"}, now), card("old", false, false, []string{"m1"}, now.Add(-48*time.Hour))})
		},
		"GET /1/boards/B1/cards/all": func(w http.ResponseWriter, r *http.Request) {
			jsonOK(w, []any{card("c", true, false, []string{"m1"}, now), card("d", false, false, []string{"m2"}, now)})
		},
	}))
	if acc, err := p.Account(context.Background()); err != nil || acc.Login != "ada" {
		t.Fatalf("account %+v %v", acc, err)
	}
	pg, err := p.List(context.Background(), Request{All: true, Since: now.Add(-time.Hour).UnixMilli()})
	if err != nil || keys(pg) != "a:open,b:closed" || len(pg.Issues[0].Labels) != 1 {
		t.Fatalf("page %+v %v", pg, err)
	}
	pg, err = p.List(context.Background(), Request{Repo: "B1", All: true})
	if err != nil || keys(pg) != "c:closed" {
		t.Fatalf("board %+v %v", pg, err)
	}
}

func TestRedmineAndOpenProject(t *testing.T) {
	rm := newProvider(t, Redmine, "rk", route(t, map[string]func(http.ResponseWriter, *http.Request){
		"GET /users/current.json": func(w http.ResponseWriter, r *http.Request) {
			if r.Header.Get("X-Redmine-API-Key") != "rk" {
				w.WriteHeader(http.StatusUnauthorized)
				return
			}
			jsonOK(w, map[string]any{"user": map[string]any{"login": "ada"}})
		},
		"GET /issues.json": func(w http.ResponseWriter, r *http.Request) {
			q := r.URL.Query()
			if q.Get("assigned_to_id") != "me" {
				t.Errorf("query %s", r.URL.RawQuery)
			}
			if q.Get("limit") == "1" {
				jsonOK(w, map[string]any{"issues": []any{}, "total_count": 0})
				return
			}
			if q.Get("status_id") != "*" || q.Get("project_id") != "web" || !strings.HasPrefix(q.Get("updated_on"), ">=2026-") {
				t.Errorf("query %s", r.URL.RawQuery)
			}
			yes := true
			jsonOK(w, map[string]any{"total_count": 150, "issues": []map[string]any{
				{"id": 7, "subject": "Open", "updated_on": "2026-12-01T10:00:00Z", "status": map[string]any{}},
				{"id": 8, "subject": "Closed", "updated_on": "2026-12-01T10:00:00Z", "closed_on": "2026-12-01T10:00:00Z", "status": map[string]any{"is_closed": &yes}},
			}})
		},
	}))
	if acc, err := rm.Account(context.Background()); err != nil || acc.Login != "ada" || !acc.CanReadIssues {
		t.Fatalf("account %+v %v", acc, err)
	}
	pg, err := rm.List(context.Background(), Request{Repo: "web", All: true, Login: "ada", Since: time.Date(2026, 11, 1, 0, 0, 0, 0, time.UTC).UnixMilli()})
	if err != nil || keys(pg) != "#7:open,#8:closed" || !pg.More || !strings.HasSuffix(pg.Issues[0].URL, "/issues/7") {
		t.Fatalf("page %+v %v", pg, err)
	}

	// The all scope (#3969): a listed project's issues, whoever they are assigned to.
	var everyone string
	rmAll := newProvider(t, Redmine, "rk", route(t, map[string]func(http.ResponseWriter, *http.Request){
		"GET /issues.json": func(w http.ResponseWriter, r *http.Request) {
			everyone = r.URL.RawQuery
			jsonOK(w, map[string]any{"total_count": 1, "issues": []map[string]any{{"id": 9, "subject": "Nobody's", "updated_on": "2026-12-01T10:00:00Z", "status": map[string]any{}}}})
		},
	}))
	if pg, err := rmAll.List(context.Background(), Request{Repo: "web"}); err != nil || keys(pg) != "#9:open" || pg.More {
		t.Fatalf("all page %+v %v", pg, err)
	}
	if q, _ := url.ParseQuery(everyone); q.Has("assigned_to_id") || q.Get("project_id") != "web" || q.Get("status_id") != "open" {
		t.Fatalf("all query %s", everyone)
	}

	op := newProvider(t, OpenProject, "opk", route(t, map[string]func(http.ResponseWriter, *http.Request){
		"GET /api/v3/users/me": func(w http.ResponseWriter, r *http.Request) {
			want := "Basic " + base64.StdEncoding.EncodeToString([]byte("apikey:opk"))
			if r.Header.Get("Authorization") != want {
				w.WriteHeader(http.StatusUnauthorized)
				return
			}
			jsonOK(w, map[string]any{"login": "ada"})
		},
		"GET /api/v3/statuses": func(w http.ResponseWriter, r *http.Request) {
			jsonOK(w, map[string]any{"_embedded": map[string]any{"elements": []map[string]any{
				{"isClosed": false, "_links": map[string]any{"self": map[string]any{"href": "/api/v3/statuses/1"}}},
				{"isClosed": true, "_links": map[string]any{"self": map[string]any{"href": "/api/v3/statuses/12"}}},
			}}})
		},
		"GET /api/v3/work_packages": func(w http.ResponseWriter, r *http.Request) {
			if !strings.Contains(r.URL.Query().Get("filters"), `"values":["me"]`) {
				t.Errorf("filters %s", r.URL.Query().Get("filters"))
			}
			jsonOK(w, map[string]any{"total": 0, "_embedded": map[string]any{"elements": []any{}}})
		},
		"GET /api/v3/projects/web/work_packages": func(w http.ResponseWriter, r *http.Request) {
			f := r.URL.Query().Get("filters")
			if strings.Contains(f, `"o"`) || !strings.Contains(f, `"<>d"`) {
				t.Errorf("filters %s", f)
			}
			jsonOK(w, map[string]any{"total": 2, "_embedded": map[string]any{"elements": []map[string]any{
				{"id": 1, "subject": "A", "updatedAt": "2026-12-01T10:00:00Z", "description": map[string]any{"raw": "text"}, "_links": map[string]any{"status": map[string]any{"href": "/api/v3/statuses/1"}}},
				{"id": 2, "subject": "B", "updatedAt": "2026-12-01T10:00:00Z", "_links": map[string]any{"status": map[string]any{"href": "/api/v3/statuses/12"}}},
			}}})
		},
	}))
	if acc, err := op.Account(context.Background()); err != nil || acc.Login != "ada" || !acc.CanReadIssues {
		t.Fatalf("account %+v %v", acc, err)
	}
	pg, err = op.List(context.Background(), Request{Repo: "web", All: true, Since: 1})
	if err != nil || keys(pg) != "#1:open,#2:closed" || pg.More || pg.Issues[0].Body != "text" {
		t.Fatalf("page %+v %v", pg, err)
	}
}

func TestDeckBoardsAsPages(t *testing.T) {
	card := func(id int, uid string, archived bool, done any) map[string]any {
		return map[string]any{"id": id, "title": fmt.Sprint("card ", id), "archived": archived, "done": done, "lastModified": 1764583200,
			"labels": []map[string]any{{"title": "Home"}}, "assignedUsers": []map[string]any{{"participant": map[string]any{"uid": uid}}}}
	}
	p := newProvider(t, Deck, "ada:app-pass", route(t, map[string]func(http.ResponseWriter, *http.Request){
		"GET /ocs/v2.php/cloud/user": func(w http.ResponseWriter, r *http.Request) {
			if r.Header.Get("OCS-APIRequest") != "true" {
				w.WriteHeader(http.StatusBadRequest)
				return
			}
			jsonOK(w, map[string]any{"ocs": map[string]any{"data": map[string]any{"id": "ada"}}})
		},
		"GET /index.php/apps/deck/api/v1.0/boards": func(w http.ResponseWriter, r *http.Request) {
			jsonOK(w, []map[string]any{{"id": 9, "archived": false}, {"id": 3}, {"id": 4, "archived": true}})
		},
		"GET /index.php/apps/deck/api/v1.0/boards/3/stacks": func(w http.ResponseWriter, r *http.Request) {
			jsonOK(w, []map[string]any{{"cards": []any{card(1, "ada", false, nil), card(2, "bob", false, nil), card(5, "ada", false, "2026-12-01T10:00:00+00:00")}}})
		},
		"GET /index.php/apps/deck/api/v1.0/boards/3/stacks/archived": func(w http.ResponseWriter, r *http.Request) {
			jsonOK(w, []map[string]any{{"cards": []any{card(6, "ada", true, nil)}}})
		},
		"GET /index.php/apps/deck/api/v1.0/boards/9/stacks": func(w http.ResponseWriter, r *http.Request) {
			jsonOK(w, []map[string]any{{"cards": []any{}}})
		},
	}))
	if acc, err := p.Account(context.Background()); err != nil || acc.Login != "ada" {
		t.Fatalf("account %+v %v", acc, err)
	}
	pg, err := p.List(context.Background(), Request{Page: 1})
	if err != nil || keys(pg) != "3#1:open" || !pg.More || pg.Issues[0].Labels[0] != "Home" {
		t.Fatalf("page 1 %+v %v", pg, err)
	}
	pg, err = p.List(context.Background(), Request{Repo: "3", All: true})
	if err != nil || keys(pg) != "3#1:open,3#5:closed,3#6:closed" {
		t.Fatalf("board %+v %v", pg, err)
	}
	if pg, err := p.List(context.Background(), Request{Page: 2}); err != nil || pg.More || len(pg.Issues) != 0 {
		t.Fatalf("page 2 %+v %v", pg, err)
	}
}

func TestAzureDevOpsWiqlAndPages(t *testing.T) {
	var queries []string
	p := newProvider(t, AzureDevOps, "pat", route(t, map[string]func(http.ResponseWriter, *http.Request){
		"GET /_apis/connectionData": func(w http.ResponseWriter, r *http.Request) {
			if r.Header.Get("Authorization") != "Basic "+base64.StdEncoding.EncodeToString([]byte(":pat")) {
				w.WriteHeader(http.StatusUnauthorized)
				return
			}
			jsonOK(w, map[string]any{"authenticatedUser": map[string]any{"providerDisplayName": "Ada"}})
		},
		"POST /_apis/wit/wiql": func(w http.ResponseWriter, r *http.Request) {
			var b struct{ Query string }
			_ = json.NewDecoder(r.Body).Decode(&b)
			queries = append(queries, b.Query)
			ids := []map[string]any{}
			for i := 1; i <= azurePerPage+1; i++ {
				ids = append(ids, map[string]any{"id": i})
			}
			jsonOK(w, map[string]any{"workItems": ids})
		},
		"GET /_apis/wit/workitems": func(w http.ResponseWriter, r *http.Request) {
			ids := strings.Split(r.URL.Query().Get("ids"), ",")
			var out []map[string]any
			for _, id := range ids {
				state := "Active"
				if id == "201" {
					state = "Done"
				}
				var n int
				fmt.Sscan(id, &n)
				out = append(out, map[string]any{"id": n, "fields": map[string]any{"System.Title": "T" + id, "System.Description": "<div>Hi &amp; <b>bye</b></div>",
					"System.State": state, "System.ChangedDate": "2026-12-01T10:00:00.12Z", "System.Tags": "web; urgent", "System.TeamProject": "Fabrikam Fiber"}})
			}
			jsonOK(w, map[string]any{"value": out})
		},
	}))
	if acc, err := p.Account(context.Background()); err != nil || acc.Login != "Ada" || !acc.CanReadIssues {
		t.Fatalf("account %+v %v", acc, err)
	}
	pg, err := p.List(context.Background(), Request{Page: 1, Repo: "Fabrikam Fiber", Labels: []string{"web"}})
	if err != nil || len(pg.Issues) != azurePerPage || !pg.More || pg.Issues[0].Body != "Hi & bye" || pg.Issues[0].Labels[1] != "urgent" ||
		!strings.HasSuffix(pg.Issues[0].URL, "/Fabrikam%20Fiber/_workitems/edit/1") || pg.Issues[0].Key != "Fabrikam Fiber#1" {
		t.Fatalf("page 1 %d %v %+v", len(pg.Issues), err, pg.Issues[0])
	}
	pg, err = p.List(context.Background(), Request{Page: 2, Repo: "Fabrikam Fiber", Labels: []string{"web"}})
	if err != nil || keys(pg) != "Fabrikam Fiber#201:closed" || pg.More {
		t.Fatalf("page 2 %+v %v", pg, err)
	}
	q := queries[1]
	if !strings.Contains(q, "[System.TeamProject] = 'Fabrikam Fiber'") || !strings.Contains(q, "NOT IN") || !strings.Contains(q, "CONTAINS 'web'") || len(queries) != 2 {
		t.Fatalf("queries %q", queries)
	}
}

func TestClickUpWorkspacesAsOneListing(t *testing.T) {
	task := func(id, typ string) map[string]any {
		return map[string]any{"id": id, "name": id, "text_content": "t", "url": "https://app.clickup.com/t/" + id, "date_updated": "1764583200000",
			"date_done": "1764583200000", "status": map[string]any{"type": typ}, "tags": []map[string]any{{"name": "ops"}}}
	}
	p := newProvider(t, ClickUp, "pk_1", route(t, map[string]func(http.ResponseWriter, *http.Request){
		"GET /api/v2/user": func(w http.ResponseWriter, r *http.Request) {
			if r.Header.Get("Authorization") != "pk_1" {
				w.WriteHeader(http.StatusUnauthorized)
				return
			}
			jsonOK(w, map[string]any{"user": map[string]any{"id": 42, "username": "ada"}})
		},
		"GET /api/v2/team": func(w http.ResponseWriter, r *http.Request) {
			jsonOK(w, map[string]any{"teams": []map[string]any{{"id": "t1"}, {"id": "t2"}}})
		},
		"GET /api/v2/team/t1/task": func(w http.ResponseWriter, r *http.Request) {
			if r.URL.Query().Get("assignees[]") != "42" || r.URL.Query().Get("include_closed") != "true" {
				t.Errorf("query %s", r.URL.RawQuery)
			}
			jsonOK(w, map[string]any{"tasks": []any{task("a", "open")}, "last_page": true})
		},
		"GET /api/v2/team/t2/task": func(w http.ResponseWriter, r *http.Request) {
			jsonOK(w, map[string]any{"tasks": []any{task("b", "closed")}, "last_page": true})
		},
		"GET /api/v2/list/900/task": func(w http.ResponseWriter, r *http.Request) {
			jsonOK(w, map[string]any{"tasks": []any{task("c", "custom")}, "last_page": false})
		},
	}))
	if acc, err := p.Account(context.Background()); err != nil || acc.Login != "ada" || !acc.CanReadIssues {
		t.Fatalf("account %+v %v", acc, err)
	}
	pg, err := p.List(context.Background(), Request{Page: 1, All: true})
	if err != nil || keys(pg) != "a:open" || !pg.More || pg.Issues[0].UpdatedAt != 1764583200000 {
		t.Fatalf("page 1 %+v %v", pg, err)
	}
	pg, err = p.List(context.Background(), Request{Page: 2, All: true})
	if err != nil || keys(pg) != "b:closed" || pg.More || pg.Issues[0].ClosedAt == 0 {
		t.Fatalf("page 2 %+v %v", pg, err)
	}
	pg, err = p.List(context.Background(), Request{Page: 1, Repo: "900"})
	if err != nil || keys(pg) != "c:open" || !pg.More {
		t.Fatalf("list %+v %v", pg, err)
	}
}
