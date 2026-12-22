package issues

import (
	"context"
	"encoding/json"
	"strings"
	"time"
)

// linearClient reads the Linear issues assigned to the API key's user over
// Linear's GraphQL API (issue-providers design D1). The query is a POST but
// only reads.
type linearClient struct {
	api     *api
	cursors *cursors
}

const linearIssues = `query($first:Int!,$after:String,$filter:IssueFilter){viewer{assignedIssues(first:$first,after:$after,filter:$filter,orderBy:updatedAt){nodes{identifier title description url updatedAt completedAt canceledAt state{type} labels{nodes{name}}} pageInfo{hasNextPage endCursor}}}}`

type linearIssue struct {
	Identifier  string `json:"identifier"`
	Title       string `json:"title"`
	Description string `json:"description"`
	URL         string `json:"url"`
	UpdatedAt   string `json:"updatedAt"`
	CompletedAt string `json:"completedAt"`
	CanceledAt  string `json:"canceledAt"`
	State       struct {
		Type string `json:"type"`
	} `json:"state"`
	Labels struct {
		Nodes []struct {
			Name string `json:"name"`
		} `json:"nodes"`
	} `json:"labels"`
}

type linearAnswer struct {
	Data   json.RawMessage `json:"data"`
	Errors []struct {
		Message    string `json:"message"`
		Extensions struct {
			Code string `json:"code"`
		} `json:"extensions"`
	} `json:"errors"`
}

// query sends one GraphQL request and decodes its data into out. A GraphQL
// error about authentication is a refused token.
func (l *linearClient) query(ctx context.Context, q string, vars map[string]any, out any) error {
	body, _ := json.Marshal(map[string]any{"query": q, "variables": vars})
	resp, err := l.api.post(ctx, "/graphql", nil, body)
	if err != nil {
		return err
	}
	var a linearAnswer
	if json.Unmarshal(resp.body, &a) != nil {
		return &Error{ReasonInvalidAnswer}
	}
	if len(a.Errors) > 0 {
		for _, e := range a.Errors {
			if strings.Contains(strings.ToUpper(e.Extensions.Code), "AUTHENTICATION") || strings.Contains(strings.ToUpper(e.Extensions.Code), "FORBIDDEN") {
				return &Error{ReasonUnauthorized}
			}
		}
		return &Error{ReasonInvalidAnswer}
	}
	if json.Unmarshal(a.Data, out) != nil {
		return &Error{ReasonInvalidAnswer}
	}
	return nil
}

func (l *linearClient) Account(ctx context.Context) (Account, error) {
	var d struct {
		Viewer struct {
			Name  string `json:"name"`
			Email string `json:"email"`
		} `json:"viewer"`
	}
	if err := l.query(ctx, `query{viewer{name email}}`, nil, &d); err != nil {
		return Account{}, err
	}
	if d.Viewer.Email == "" && d.Viewer.Name == "" {
		return Account{}, &Error{ReasonInvalidAnswer}
	}
	// Every Linear API key can read its user's issues.
	return Account{Login: firstOf(d.Viewer.Email, d.Viewer.Name), CanReadIssues: true}, nil
}

// List reads one page of the viewer's assigned issues. Linear orders by the
// newest change only; labels are checked by Matches after the listing.
func (l *linearClient) List(ctx context.Context, r Request) (*Page, error) {
	filter := map[string]any{}
	if r.Repo != "" {
		filter["team"] = map[string]any{"key": map[string]any{"eq": r.Repo}}
	}
	if !r.All {
		filter["state"] = map[string]any{"type": map[string]any{"nin": []string{"completed", "canceled"}}}
	}
	if r.Since > 0 {
		filter["updatedAt"] = map[string]any{"gte": time.UnixMilli(r.Since).Add(-time.Second).UTC().Format(time.RFC3339)}
	}
	key, _ := json.Marshal(filter)
	var keep []linearIssue
	read := func(keepIt bool) fetchFn {
		return func(token string) (string, error) {
			vars := map[string]any{"first": PerPage, "filter": filter}
			if token != "" {
				vars["after"] = token
			}
			var d struct {
				Viewer struct {
					Assigned struct {
						Nodes    []linearIssue `json:"nodes"`
						PageInfo struct {
							HasNext   bool   `json:"hasNextPage"`
							EndCursor string `json:"endCursor"`
						} `json:"pageInfo"`
					} `json:"assignedIssues"`
				} `json:"viewer"`
			}
			if err := l.query(ctx, linearIssues, vars, &d); err != nil {
				return "", err
			}
			if keepIt {
				keep = d.Viewer.Assigned.Nodes
			}
			if !d.Viewer.Assigned.PageInfo.HasNext {
				return "", nil
			}
			return d.Viewer.Assigned.PageInfo.EndCursor, nil
		}
	}
	more, err := l.cursors.page(string(key), r.Page, read(false), read(true))
	if err != nil {
		return nil, err
	}
	p := &Page{More: more}
	for _, it := range keep {
		if it.Identifier == "" {
			continue
		}
		is := Issue{Key: it.Identifier, Title: it.Title, Body: it.Description, URL: it.URL, State: Open, UpdatedAt: parseTime(it.UpdatedAt)}
		if it.State.Type == "completed" || it.State.Type == "canceled" {
			is.State, is.ClosedAt = Closed, parseTime(firstOf(it.CompletedAt, it.CanceledAt))
			if is.ClosedAt == 0 {
				is.ClosedAt = is.UpdatedAt
			}
		}
		for _, n := range it.Labels.Nodes {
			is.Labels = append(is.Labels, n.Name)
		}
		p.Issues = append(p.Issues, is)
	}
	return p, nil
}
