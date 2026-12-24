package issues

import (
	"context"
	"encoding/json"
	"net/url"
	"strconv"
	"strings"
	"time"
)

// openProjectClient reads OpenProject work packages assigned to the API key's
// user over API v3 (issue-providers design D1). Whether a status is closed
// comes from the statuses list, read once per run. OpenProject has no labels.
type openProjectClient struct {
	api    *api
	host   string
	closed map[string]bool // status href → closed
}

type opWorkPackage struct {
	ID          int    `json:"id"`
	Subject     string `json:"subject"`
	UpdatedAt   string `json:"updatedAt"`
	Description struct {
		Raw string `json:"raw"`
	} `json:"description"`
	Links struct {
		Status struct {
			Href string `json:"href"`
		} `json:"status"`
	} `json:"_links"`
}

func opFilters(r Request, now time.Time) string {
	f := []map[string]any{{"assignee": map[string]any{"operator": "=", "values": []string{"me"}}}}
	if !r.All {
		f = append(f, map[string]any{"status": map[string]any{"operator": "o", "values": []string{}}})
	}
	if r.Since > 0 {
		from := time.UnixMilli(r.Since).Add(-time.Second).UTC().Format(time.RFC3339)
		to := now.Add(24 * time.Hour).UTC().Format(time.RFC3339)
		f = append(f, map[string]any{"updatedAt": map[string]any{"operator": "<>d", "values": []string{from, to}}})
	}
	var b strings.Builder
	enc := json.NewEncoder(&b)
	enc.SetEscapeHTML(false) // "<>d" stays readable in the query
	_ = enc.Encode(f)
	return strings.TrimSpace(b.String())
}

func (o *openProjectClient) Account(ctx context.Context) (Account, error) {
	resp, err := o.api.get(ctx, "/users/me", nil, "")
	if err != nil {
		return Account{}, err
	}
	var u struct {
		Login string `json:"login"`
		Name  string `json:"name"`
	}
	if json.Unmarshal(resp.body, &u) != nil || (u.Login == "" && u.Name == "") {
		return Account{}, &Error{ReasonInvalidAnswer}
	}
	_, err = o.api.get(ctx, "/work_packages", url.Values{"pageSize": {"1"}, "filters": {opFilters(Request{}, o.api.now())}}, "")
	return probed(Account{Login: firstOf(u.Login, u.Name)}, err)
}

func (o *openProjectClient) statuses(ctx context.Context) error {
	if o.closed != nil {
		return nil
	}
	resp, err := o.api.get(ctx, "/statuses", nil, "")
	if err != nil {
		return err
	}
	var raw struct {
		Embedded struct {
			Elements []struct {
				IsClosed bool `json:"isClosed"`
				Links    struct {
					Self struct {
						Href string `json:"href"`
					} `json:"self"`
				} `json:"_links"`
			} `json:"elements"`
		} `json:"_embedded"`
	}
	if json.Unmarshal(resp.body, &raw) != nil {
		return &Error{ReasonInvalidAnswer}
	}
	o.closed = map[string]bool{}
	for _, s := range raw.Embedded.Elements {
		o.closed[s.Links.Self.Href] = s.IsClosed
	}
	return nil
}

func (o *openProjectClient) List(ctx context.Context, r Request) (*Page, error) {
	if err := o.statuses(ctx); err != nil {
		return nil, err
	}
	page := max(r.Page, 1)
	q := url.Values{"filters": {opFilters(r, o.api.now())}, "sortBy": {`[["updatedAt","asc"]]`}, "pageSize": {strconv.Itoa(PerPage)}, "offset": {strconv.Itoa(page)}}
	path := "/work_packages"
	if r.Repo != "" {
		path = "/projects/" + url.PathEscape(r.Repo) + "/work_packages"
	}
	resp, err := o.api.get(ctx, path, q, "")
	if err != nil {
		return nil, err
	}
	var raw struct {
		Total    int `json:"total"`
		Embedded struct {
			Elements []opWorkPackage `json:"elements"`
		} `json:"_embedded"`
	}
	if err := json.Unmarshal(resp.body, &raw); err != nil {
		return nil, &Error{ReasonInvalidAnswer}
	}
	p := &Page{More: page*PerPage < raw.Total}
	for _, wp := range raw.Embedded.Elements {
		if wp.ID <= 0 {
			continue
		}
		id := strconv.Itoa(wp.ID)
		is := Issue{Key: "#" + id, Title: wp.Subject, Body: wp.Description.Raw, URL: o.host + "/work_packages/" + id, State: Open, UpdatedAt: parseTime(wp.UpdatedAt)}
		if o.closed[wp.Links.Status.Href] {
			is.State, is.ClosedAt = Closed, is.UpdatedAt
		}
		p.Issues = append(p.Issues, is)
	}
	return p, nil
}
