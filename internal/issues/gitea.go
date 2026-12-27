package issues

import (
	"context"
	"encoding/json"
	"net/url"
	"strconv"
	"strings"
)

// giteaClient reads Gitea and Forgejo (Codeberg included) issues over REST v1
// (issue-providers design D1). Both share the API.
type giteaClient struct{ api *api }

// GiteaPerPage is the page size: Gitea's default MAX_RESPONSE_ITEMS is 50.
const GiteaPerPage = 50

type giteaIssue struct {
	Number     int             `json:"number"`
	Title      string          `json:"title"`
	Body       string          `json:"body"`
	HTMLURL    string          `json:"html_url"`
	State      string          `json:"state"`
	ClosedAt   string          `json:"closed_at"`
	UpdatedAt  string          `json:"updated_at"`
	PullReq    json.RawMessage `json:"pull_request"`
	Repository struct {
		FullName string `json:"full_name"`
	} `json:"repository"`
	Labels []struct {
		Name string `json:"name"`
	} `json:"labels"`
}

func (g *giteaClient) Account(ctx context.Context) (Account, error) {
	resp, err := g.api.get(ctx, "/user", nil, "")
	if err != nil {
		return Account{}, err
	}
	var u struct {
		Login string `json:"login"`
	}
	if json.Unmarshal(resp.body, &u) != nil || u.Login == "" {
		return Account{}, &Error{ReasonInvalidAnswer}
	}
	_, err = g.api.get(ctx, "/repos/issues/search", url.Values{"type": {"issues"}, "assigned": {"true"}, "state": {"open"}, "limit": {"1"}}, "")
	return probed(Account{Login: u.Login}, err)
}

// List reads one page: GET /repos/issues/search?assigned=true for the assigned
// scope, GET /repos/{owner}/{repo}/issues?assigned_by=<login> per repository.
func (g *giteaClient) List(ctx context.Context, r Request) (*Page, error) {
	q := url.Values{"type": {"issues"}, "limit": {strconv.Itoa(GiteaPerPage)}, "page": {strconv.Itoa(max(r.Page, 1))}, "state": {"open"}}
	if r.All {
		q.Set("state", "all")
	}
	if r.Since > 0 {
		q.Set("since", isoTime(r.Since))
	}
	if len(r.Labels) > 0 {
		q.Set("labels", strings.Join(r.Labels, ","))
	}
	path := "/repos/issues/search"
	if r.Repo == "" {
		q.Set("assigned", "true")
	} else {
		owner, name, _ := strings.Cut(r.Repo, "/")
		path = "/repos/" + url.PathEscape(owner) + "/" + url.PathEscape(name) + "/issues"
		if r.Login != "" {
			q.Set("assigned_by", r.Login)
		}
	}
	resp, err := g.api.get(ctx, path, q, r.ETag)
	if err != nil {
		return nil, err
	}
	if resp.notModified {
		return &Page{NotModified: true, ETag: r.ETag}, nil
	}
	var raw []giteaIssue
	if err := json.Unmarshal(resp.body, &raw); err != nil {
		return nil, &Error{ReasonInvalidAnswer}
	}
	more := len(raw) >= GiteaPerPage
	if l := resp.header.Get("Link"); l != "" {
		more = strings.Contains(l, `rel="next"`)
	}
	p := &Page{ETag: resp.header.Get("ETag"), More: more}
	for _, it := range raw {
		if len(it.PullReq) > 0 && string(it.PullReq) != "null" {
			continue
		}
		repo := firstOf(it.Repository.FullName, r.Repo)
		if repo == "" || it.Number <= 0 {
			continue
		}
		is := Issue{Key: repo + "#" + strconv.Itoa(it.Number), Title: it.Title, Body: it.Body, URL: it.HTMLURL, State: Open, UpdatedAt: parseTime(it.UpdatedAt)}
		if it.State == "closed" {
			is.State, is.ClosedAt = Closed, parseTime(it.ClosedAt)
		}
		for _, l := range it.Labels {
			is.Labels = append(is.Labels, l.Name)
		}
		p.Issues = append(p.Issues, is)
	}
	return p, nil
}
