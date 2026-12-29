package issues

import (
	"context"
	"encoding/json"
	"fmt"
	"net/url"
	"strconv"
	"strings"
)

// clickUpClient reads the ClickUp tasks assigned to the token's user
// (issue-providers design D1): every workspace for the assigned scope, or the
// named lists. Pages of several workspaces are walked in order.
type clickUpClient struct {
	api     *api
	uid     string
	teams   []string
	cursors *cursors
}

type clickUpTask struct {
	ID          string `json:"id"`
	CustomID    string `json:"custom_id"`
	Name        string `json:"name"`
	TextContent string `json:"text_content"`
	URL         string `json:"url"`
	DateUpdated string `json:"date_updated"`
	DateClosed  string `json:"date_closed"`
	DateDone    string `json:"date_done"`
	Status      struct {
		Type string `json:"type"`
	} `json:"status"`
	Tags []struct {
		Name string `json:"name"`
	} `json:"tags"`
}

func (c *clickUpClient) user(ctx context.Context) (string, string, error) {
	resp, err := c.api.get(ctx, "/api/v2/user", nil, "")
	if err != nil {
		return "", "", err
	}
	var u struct {
		User struct {
			ID       json.Number `json:"id"`
			Username string      `json:"username"`
			Email    string      `json:"email"`
		} `json:"user"`
	}
	if json.Unmarshal(resp.body, &u) != nil || u.User.ID == "" {
		return "", "", &Error{ReasonInvalidAnswer}
	}
	c.uid = u.User.ID.String()
	return c.uid, firstOf(u.User.Username, u.User.Email), nil
}

func (c *clickUpClient) workspaces(ctx context.Context) ([]string, error) {
	if c.teams != nil {
		return c.teams, nil
	}
	resp, err := c.api.get(ctx, "/api/v2/team", nil, "")
	if err != nil {
		return nil, err
	}
	var raw struct {
		Teams []struct {
			ID string `json:"id"`
		} `json:"teams"`
	}
	if json.Unmarshal(resp.body, &raw) != nil {
		return nil, &Error{ReasonInvalidAnswer}
	}
	c.teams = []string{}
	for _, t := range raw.Teams {
		if t.ID != "" {
			c.teams = append(c.teams, t.ID)
		}
	}
	return c.teams, nil
}

func (c *clickUpClient) Account(ctx context.Context) (Account, error) {
	_, login, err := c.user(ctx)
	if err != nil {
		return Account{}, err
	}
	_, err = c.workspaces(ctx)
	return probed(Account{Login: login}, err)
}

// tasks reads one page (0-based) of a workspace's or a list's tasks.
func (c *clickUpClient) tasks(ctx context.Context, path string, r Request, page int) ([]clickUpTask, bool, error) {
	q := url.Values{"page": {strconv.Itoa(page)}, "order_by": {"updated"}, "reverse": {"true"}, "subtasks": {"true"}, "assignees[]": {c.uid}}
	if r.All {
		q.Set("include_closed", "true")
	}
	if r.Since > 0 {
		q.Set("date_updated_gt", strconv.FormatInt(r.Since-1000, 10))
	}
	for _, l := range r.Labels {
		q.Add("tags[]", l)
	}
	resp, err := c.api.get(ctx, path, q, "")
	if err != nil {
		return nil, false, err
	}
	var raw struct {
		Tasks    []clickUpTask `json:"tasks"`
		LastPage *bool         `json:"last_page"`
	}
	if json.Unmarshal(resp.body, &raw) != nil {
		return nil, false, &Error{ReasonInvalidAnswer}
	}
	last := len(raw.Tasks) < PerPage
	if raw.LastPage != nil {
		last = *raw.LastPage
	}
	return raw.Tasks, last, nil
}

func (c *clickUpClient) List(ctx context.Context, r Request) (*Page, error) {
	if c.uid == "" {
		if _, _, err := c.user(ctx); err != nil {
			return nil, err
		}
	}
	var keep []clickUpTask
	var more bool
	if r.Repo != "" {
		tasks, last, err := c.tasks(ctx, "/api/v2/list/"+url.PathEscape(r.Repo)+"/task", r, max(r.Page, 1)-1)
		if err != nil {
			return nil, err
		}
		keep, more = tasks, !last
	} else {
		teams, err := c.workspaces(ctx)
		if err != nil {
			return nil, err
		}
		if len(teams) == 0 {
			return &Page{}, nil
		}
		// A page token is "<workspace index>:<page>"; "" is the first.
		read := func(keepIt bool) fetchFn {
			return func(token string) (string, error) {
				ti, pg := 0, 0
				if token != "" {
					fmt.Sscanf(token, "%d:%d", &ti, &pg)
				}
				tasks, last, err := c.tasks(ctx, "/api/v2/team/"+url.PathEscape(teams[ti])+"/task", r, pg)
				if err != nil {
					return "", err
				}
				if keepIt {
					keep = tasks
				}
				switch {
				case !last:
					return fmt.Sprintf("%d:%d", ti, pg+1), nil
				case ti+1 < len(teams):
					return fmt.Sprintf("%d:0", ti+1), nil
				}
				return "", nil
			}
		}
		key := strconv.FormatBool(r.All) + "|" + strconv.FormatInt(r.Since, 10) + "|" + strings.Join(r.Labels, ",")
		if more, err = c.cursors.page(key, r.Page, read(false), read(true)); err != nil {
			return nil, err
		}
	}
	p := &Page{More: more}
	for _, t := range keep {
		if t.ID == "" {
			continue
		}
		is := Issue{Key: firstOf(t.CustomID, t.ID), Title: t.Name, Body: t.TextContent, URL: t.URL, State: Open, UpdatedAt: parseMillis(t.DateUpdated)}
		if t.Status.Type == "closed" || t.Status.Type == "done" {
			is.State = Closed
			is.ClosedAt = parseMillis(firstOf(t.DateDone, t.DateClosed))
			if is.ClosedAt == 0 {
				is.ClosedAt = is.UpdatedAt
			}
		}
		for _, tg := range t.Tags {
			is.Labels = append(is.Labels, tg.Name)
		}
		p.Issues = append(p.Issues, is)
	}
	return p, nil
}
