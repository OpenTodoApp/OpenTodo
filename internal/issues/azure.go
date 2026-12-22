package issues

import (
	"context"
	"encoding/json"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"time"
)

// azureClient reads Azure DevOps work items assigned to the token's user
// (issue-providers design D1): a WIQL query (a POST that only reads) gives the
// ids, oldest change first, and each page reads up to 200 of them. The host is
// the organization (https://dev.azure.com/<org>) or a server's collection.
type azureClient struct {
	api  *api
	host string
	ids  map[string][]int // per listing, read once per run
}

const (
	azureVersion = "6.0"
	azurePerPage = 200
	azureFields  = "System.Id,System.Title,System.Description,System.State,System.ChangedDate,System.Tags,System.TeamProject,Microsoft.VSTS.Common.ClosedDate"
)

// azureDone are the states of the stock processes (Agile, Scrum, CMMI, Basic)
// that end a work item.
var azureDone = []string{"Closed", "Done", "Removed", "Resolved", "Completed"}

func (a *azureClient) Account(ctx context.Context) (Account, error) {
	resp, err := a.api.get(ctx, "/_apis/connectionData", nil, "")
	if err != nil {
		return Account{}, err
	}
	var c struct {
		User struct {
			Name string `json:"providerDisplayName"`
		} `json:"authenticatedUser"`
	}
	if json.Unmarshal(resp.body, &c) != nil || c.User.Name == "" {
		return Account{}, &Error{ReasonInvalidAnswer}
	}
	_, err = a.wiql(ctx, Request{}, 1)
	return probed(Account{Login: c.User.Name}, err)
}

func wiqlString(s string) string { return "'" + strings.ReplaceAll(s, "'", "''") + "'" }

func (a *azureClient) wiql(ctx context.Context, r Request, top int) ([]int, error) {
	parts := []string{"[System.AssignedTo] = @Me"}
	if r.Repo != "" {
		parts = append(parts, "[System.TeamProject] = "+wiqlString(r.Repo))
	}
	if !r.All {
		quoted := make([]string, len(azureDone))
		for i, s := range azureDone {
			quoted[i] = wiqlString(s)
		}
		parts = append(parts, "[System.State] NOT IN ("+strings.Join(quoted, ", ")+")")
	}
	if r.Since > 0 {
		parts = append(parts, "[System.ChangedDate] >= "+wiqlString(time.UnixMilli(r.Since).Add(-time.Second).UTC().Format(time.RFC3339)))
	}
	for _, l := range r.Labels {
		parts = append(parts, "[System.Tags] CONTAINS "+wiqlString(l))
	}
	q := "SELECT [System.Id] FROM WorkItems WHERE " + strings.Join(parts, " AND ") + " ORDER BY [System.ChangedDate] ASC"
	body, _ := json.Marshal(map[string]string{"query": q})
	resp, err := a.api.post(ctx, "/_apis/wit/wiql", url.Values{"api-version": {azureVersion}, "timePrecision": {"true"}, "$top": {strconv.Itoa(top)}}, body)
	if err != nil {
		return nil, err
	}
	var raw struct {
		WorkItems []struct {
			ID int `json:"id"`
		} `json:"workItems"`
	}
	if json.Unmarshal(resp.body, &raw) != nil {
		return nil, &Error{ReasonInvalidAnswer}
	}
	ids := make([]int, 0, len(raw.WorkItems))
	for _, w := range raw.WorkItems {
		ids = append(ids, w.ID)
	}
	return ids, nil
}

func (a *azureClient) List(ctx context.Context, r Request) (*Page, error) {
	key := r.Repo + "|" + strconv.FormatBool(r.All) + "|" + strconv.FormatInt(r.Since, 10) + "|" + strings.Join(r.Labels, ",")
	if a.ids == nil {
		a.ids = map[string][]int{}
	}
	ids, ok := a.ids[key]
	if !ok || max(r.Page, 1) == 1 {
		var err error
		if ids, err = a.wiql(ctx, r, 20000); err != nil {
			return nil, err
		}
		a.ids[key] = ids
	}
	start := (max(r.Page, 1) - 1) * azurePerPage
	p := &Page{}
	if start >= len(ids) {
		return p, nil
	}
	end := min(start+azurePerPage, len(ids))
	p.More = end < len(ids)
	strs := make([]string, 0, end-start)
	for _, id := range ids[start:end] {
		strs = append(strs, strconv.Itoa(id))
	}
	resp, err := a.api.get(ctx, "/_apis/wit/workitems", url.Values{"ids": {strings.Join(strs, ",")}, "fields": {azureFields}, "api-version": {azureVersion}, "errorPolicy": {"omit"}}, "")
	if err != nil {
		return nil, err
	}
	var raw struct {
		Value []struct {
			ID     int `json:"id"`
			Fields struct {
				Title       string `json:"System.Title"`
				Description string `json:"System.Description"`
				State       string `json:"System.State"`
				Changed     string `json:"System.ChangedDate"`
				Tags        string `json:"System.Tags"`
				Project     string `json:"System.TeamProject"`
				ClosedDate  string `json:"Microsoft.VSTS.Common.ClosedDate"`
			} `json:"fields"`
		} `json:"value"`
	}
	if json.Unmarshal(resp.body, &raw) != nil {
		return nil, &Error{ReasonInvalidAnswer}
	}
	for _, w := range raw.Value {
		if w.ID <= 0 {
			continue
		}
		f := w.Fields
		id := strconv.Itoa(w.ID)
		is := Issue{Key: f.Project + "#" + id, Title: f.Title, Body: htmlText(f.Description),
			URL: a.host + "/" + url.PathEscape(f.Project) + "/_workitems/edit/" + id, State: Open, UpdatedAt: parseTime(f.Changed)}
		if slices.Contains(azureDone, f.State) {
			is.State, is.ClosedAt = Closed, parseTime(f.ClosedDate)
			if is.ClosedAt == 0 {
				is.ClosedAt = is.UpdatedAt
			}
		}
		for t := range strings.SplitSeq(f.Tags, ";") {
			if t = strings.TrimSpace(t); t != "" {
				is.Labels = append(is.Labels, t)
			}
		}
		p.Issues = append(p.Issues, is)
	}
	return p, nil
}
