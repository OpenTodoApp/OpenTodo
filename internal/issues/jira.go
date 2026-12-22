package issues

import (
	"context"
	"encoding/json"
	"net/url"
	"strconv"
	"strings"
)

// jiraClient reads Jira Cloud and Jira Data Center issues over REST v2 with
// JQL (issue-providers design D1). Cloud pages with nextPageToken
// (/search/jql), Data Center with startAt (/search).
type jiraClient struct {
	api     *api
	host    string
	cloud   bool
	cursors *cursors
}

const jiraFields = "summary,description,status,labels,updated,resolutiondate"

type jiraIssue struct {
	Key    string `json:"key"`
	Fields struct {
		Summary     string   `json:"summary"`
		Description string   `json:"description"`
		Updated     string   `json:"updated"`
		Resolved    string   `json:"resolutiondate"`
		Labels      []string `json:"labels"`
		Status      struct {
			Category struct {
				Key string `json:"key"`
			} `json:"statusCategory"`
		} `json:"status"`
	} `json:"fields"`
}

func (j *jiraClient) Account(ctx context.Context) (Account, error) {
	resp, err := j.api.get(ctx, "/rest/api/2/myself", nil, "")
	if err != nil {
		return Account{}, err
	}
	var u struct {
		Name        string `json:"name"`
		Email       string `json:"emailAddress"`
		DisplayName string `json:"displayName"`
		AccountID   string `json:"accountId"`
	}
	if json.Unmarshal(resp.body, &u) != nil || (u.Name == "" && u.AccountID == "") {
		return Account{}, &Error{ReasonInvalidAnswer}
	}
	acc := Account{Login: firstOf(u.Name, firstOf(u.Email, u.DisplayName))}
	_, err = j.search(ctx, "assignee = currentUser()", 1, "", 0)
	return probed(acc, err)
}

// jql is the query of one listing: issues assigned to the token's user,
// optionally in one project, open only on a first listing, changed since the
// cursor (as relative minutes, which do not depend on the user's time zone),
// with every label, oldest change first.
func (j *jiraClient) jql(r Request) string {
	parts := []string{"assignee = currentUser()"}
	if r.Repo != "" {
		parts = append(parts, "project = "+jqlString(r.Repo))
	}
	if !r.All {
		parts = append(parts, "statusCategory != Done")
	}
	if r.Since > 0 {
		mins := (j.api.now().UnixMilli()-r.Since)/60000 + 2
		parts = append(parts, `updated >= "-`+strconv.FormatInt(max(mins, 1), 10)+`m"`)
	}
	for _, l := range r.Labels {
		parts = append(parts, "labels = "+jqlString(l))
	}
	return strings.Join(parts, " AND ") + " ORDER BY updated ASC"
}

func jqlString(s string) string {
	return `"` + strings.NewReplacer(`\`, `\\`, `"`, `\"`).Replace(s) + `"`
}

type jiraPage struct {
	Issues        []jiraIssue `json:"issues"`
	NextPageToken string      `json:"nextPageToken"`
	IsLast        *bool       `json:"isLast"`
	StartAt       int         `json:"startAt"`
	Total         int         `json:"total"`
}

func (j *jiraClient) search(ctx context.Context, jql string, n int, token string, startAt int) (*jiraPage, error) {
	q := url.Values{"jql": {jql}, "fields": {jiraFields}, "maxResults": {strconv.Itoa(n)}}
	path := "/rest/api/2/search"
	if j.cloud {
		path += "/jql"
		if token != "" {
			q.Set("nextPageToken", token)
		}
	} else {
		q.Set("startAt", strconv.Itoa(startAt))
	}
	resp, err := j.api.get(ctx, path, q, "")
	if err != nil {
		return nil, err
	}
	var pg jiraPage
	if err := json.Unmarshal(resp.body, &pg); err != nil {
		return nil, &Error{ReasonInvalidAnswer}
	}
	return &pg, nil
}

func (j *jiraClient) List(ctx context.Context, r Request) (*Page, error) {
	jql := j.jql(r)
	out := &Page{}
	var keep *jiraPage
	if j.cloud {
		fetch := func(keepIt bool) fetchFn {
			return func(token string) (string, error) {
				pg, err := j.search(ctx, jql, PerPage, token, 0)
				if err != nil {
					return "", err
				}
				if keepIt {
					keep = pg
				}
				if pg.IsLast != nil && *pg.IsLast {
					return "", nil
				}
				return pg.NextPageToken, nil
			}
		}
		more, err := j.cursors.page(jql, r.Page, fetch(false), fetch(true))
		if err != nil {
			return nil, err
		}
		out.More = more
	} else {
		start := (max(r.Page, 1) - 1) * PerPage
		pg, err := j.search(ctx, jql, PerPage, "", start)
		if err != nil {
			return nil, err
		}
		keep = pg
		out.More = start+len(pg.Issues) < pg.Total
	}
	if keep == nil {
		return out, nil
	}
	for _, it := range keep.Issues {
		if it.Key == "" {
			continue
		}
		is := Issue{Key: it.Key, Title: it.Fields.Summary, Body: it.Fields.Description, URL: j.host + "/browse/" + url.PathEscape(it.Key),
			State: Open, UpdatedAt: parseTime(it.Fields.Updated), Labels: it.Fields.Labels}
		if it.Fields.Status.Category.Key == "done" {
			is.State = Closed
			is.ClosedAt = parseTime(it.Fields.Resolved)
			if is.ClosedAt == 0 {
				is.ClosedAt = is.UpdatedAt
			}
		}
		out.Issues = append(out.Issues, is)
	}
	return out, nil
}
