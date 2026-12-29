package issues

import (
	"context"
	"encoding/json"
	"net/url"
	"strconv"
	"time"
)

// redmineClient reads Redmine issues assigned to the API key's user over the
// REST API (issue-providers design D1), or every issue of a listed project for
// the all scope. Redmine has no labels.
type redmineClient struct {
	api  *api
	host string
}

type redmineIssue struct {
	ID          int    `json:"id"`
	Subject     string `json:"subject"`
	Description string `json:"description"`
	UpdatedOn   string `json:"updated_on"`
	ClosedOn    string `json:"closed_on"`
	Status      struct {
		IsClosed *bool `json:"is_closed"`
	} `json:"status"`
}

func (c *redmineClient) Account(ctx context.Context) (Account, error) {
	resp, err := c.api.get(ctx, "/users/current.json", nil, "")
	if err != nil {
		return Account{}, err
	}
	var u struct {
		User struct {
			Login string `json:"login"`
		} `json:"user"`
	}
	if json.Unmarshal(resp.body, &u) != nil || u.User.Login == "" {
		return Account{}, &Error{ReasonInvalidAnswer}
	}
	_, err = c.api.get(ctx, "/issues.json", url.Values{"assigned_to_id": {"me"}, "limit": {"1"}}, "")
	return probed(Account{Login: u.User.Login}, err)
}

func (c *redmineClient) List(ctx context.Context, r Request) (*Page, error) {
	offset := (max(r.Page, 1) - 1) * PerPage
	q := url.Values{"assigned_to_id": {"me"}, "status_id": {"open"}, "sort": {"updated_on"}, "offset": {strconv.Itoa(offset)}, "limit": {strconv.Itoa(PerPage)}}
	if r.All {
		q.Set("status_id", "*")
	}
	if r.Since > 0 {
		q.Set("updated_on", ">="+time.UnixMilli(r.Since).Add(-time.Second).UTC().Format(time.RFC3339))
	}
	if r.Repo != "" {
		q.Set("project_id", r.Repo)
		if r.Login == "" { // the all scope: whoever the issue is assigned to
			q.Del("assigned_to_id")
		}
	}
	resp, err := c.api.get(ctx, "/issues.json", q, "")
	if err != nil {
		return nil, err
	}
	var raw struct {
		Issues []redmineIssue `json:"issues"`
		Total  int            `json:"total_count"`
	}
	if err := json.Unmarshal(resp.body, &raw); err != nil {
		return nil, &Error{ReasonInvalidAnswer}
	}
	p := &Page{More: offset+len(raw.Issues) < raw.Total}
	for _, it := range raw.Issues {
		if it.ID <= 0 {
			continue
		}
		id := strconv.Itoa(it.ID)
		is := Issue{Key: "#" + id, Title: it.Subject, Body: it.Description, URL: c.host + "/issues/" + id, State: Open, UpdatedAt: parseTime(it.UpdatedOn)}
		// is_closed is on Redmine 5.1 and later; before, closed_on is the sign.
		closed := it.ClosedOn != ""
		if it.Status.IsClosed != nil {
			closed = *it.Status.IsClosed
		}
		if closed {
			is.State, is.ClosedAt = Closed, parseTime(it.ClosedOn)
			if is.ClosedAt == 0 {
				is.ClosedAt = is.UpdatedAt
			}
		}
		p.Issues = append(p.Issues, is)
	}
	return p, nil
}
