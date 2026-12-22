package issues

import (
	"context"
	"encoding/json"
	"net/url"
	"slices"
)

// trelloClient reads the Trello cards the token's member is on (issue-providers
// design D1). Trello answers a whole listing at once; changes since the cursor
// are picked here. A card is done when it is archived or its due date is
// marked complete.
type trelloClient struct {
	api *api
	me  string // member id, learned on first use
}

const trelloFields = "name,desc,url,shortLink,closed,dueComplete,dateLastActivity,labels,idMembers"

type trelloCard struct {
	Name         string   `json:"name"`
	Desc         string   `json:"desc"`
	URL          string   `json:"url"`
	ShortLink    string   `json:"shortLink"`
	Closed       bool     `json:"closed"`
	DueComplete  bool     `json:"dueComplete"`
	LastActivity string   `json:"dateLastActivity"`
	IDMembers    []string `json:"idMembers"`
	Labels       []struct {
		Name string `json:"name"`
	} `json:"labels"`
}

func (t *trelloClient) member(ctx context.Context) (id, username string, err error) {
	resp, err := t.api.get(ctx, "/1/members/me", url.Values{"fields": {"username"}}, "")
	if err != nil {
		return "", "", err
	}
	var m struct {
		ID       string `json:"id"`
		Username string `json:"username"`
	}
	if json.Unmarshal(resp.body, &m) != nil || m.ID == "" {
		return "", "", &Error{ReasonInvalidAnswer}
	}
	return m.ID, m.Username, nil
}

func (t *trelloClient) Account(ctx context.Context) (Account, error) {
	id, username, err := t.member(ctx)
	if err != nil {
		return Account{}, err
	}
	t.me = id
	_, err = t.api.get(ctx, "/1/members/me/cards", url.Values{"filter": {"open"}, "fields": {"name"}, "limit": {"1"}}, "")
	return probed(Account{Login: username}, err)
}

func (t *trelloClient) List(ctx context.Context, r Request) (*Page, error) {
	filter := "open"
	if r.All {
		filter = "all"
	}
	q := url.Values{"fields": {trelloFields}}
	path := "/1/members/me/cards"
	if r.Repo == "" {
		q.Set("filter", filter)
	} else {
		if t.me == "" {
			id, _, err := t.member(ctx)
			if err != nil {
				return nil, err
			}
			t.me = id
		}
		path = "/1/boards/" + url.PathEscape(r.Repo) + "/cards/" + filter
	}
	resp, err := t.api.get(ctx, path, q, "")
	if err != nil {
		return nil, err
	}
	var raw []trelloCard
	if err := json.Unmarshal(resp.body, &raw); err != nil {
		return nil, &Error{ReasonInvalidAnswer}
	}
	p := &Page{}
	for _, c := range raw {
		if c.ShortLink == "" || (r.Repo != "" && !slices.Contains(c.IDMembers, t.me)) {
			continue
		}
		updated := parseTime(c.LastActivity)
		if r.Since > 0 && updated < r.Since-1000 {
			continue
		}
		is := Issue{Key: c.ShortLink, Title: c.Name, Body: c.Desc, URL: c.URL, State: Open, UpdatedAt: updated}
		if c.Closed || c.DueComplete {
			is.State, is.ClosedAt = Closed, updated
		}
		for _, l := range c.Labels {
			if l.Name != "" {
				is.Labels = append(is.Labels, l.Name)
			}
		}
		p.Issues = append(p.Issues, is)
	}
	return p, nil
}
