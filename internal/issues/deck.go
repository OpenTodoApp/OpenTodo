package issues

import (
	"context"
	"encoding/json"
	"fmt"
	"net/url"
	"slices"
	"strconv"
)

// deckClient reads the Nextcloud Deck cards assigned to the user (issue-providers
// design D1). Deck lists a board's cards by stack; each page of the assigned
// scope is one board, and the repositories scope names boards. Changes since
// the cursor are picked here. A card is done when it is marked done or
// archived.
type deckClient struct {
	api  *api
	host string
	uid  string
}

const deckAPI = "/index.php/apps/deck/api/v1.0"

type deckCard struct {
	ID           int             `json:"id"`
	Title        string          `json:"title"`
	Description  string          `json:"description"`
	Archived     bool            `json:"archived"`
	Done         json.RawMessage `json:"done"`
	LastModified int64           `json:"lastModified"`
	DeletedAt    int64           `json:"deletedAt"`
	Labels       []struct {
		Title string `json:"title"`
	} `json:"labels"`
	AssignedUsers []deckAssignment `json:"assignedUsers"`
}

type deckAssignment struct {
	Participant struct {
		UID string `json:"uid"`
	} `json:"participant"`
}

func (d *deckClient) user(ctx context.Context) (string, error) {
	if d.uid != "" {
		return d.uid, nil
	}
	resp, err := d.api.get(ctx, "/ocs/v2.php/cloud/user", url.Values{"format": {"json"}}, "")
	if err != nil {
		return "", err
	}
	var u struct {
		OCS struct {
			Data struct {
				ID string `json:"id"`
			} `json:"data"`
		} `json:"ocs"`
	}
	if json.Unmarshal(resp.body, &u) != nil || u.OCS.Data.ID == "" {
		return "", &Error{ReasonInvalidAnswer}
	}
	d.uid = u.OCS.Data.ID
	return d.uid, nil
}

func (d *deckClient) Account(ctx context.Context) (Account, error) {
	uid, err := d.user(ctx)
	if err != nil {
		return Account{}, err
	}
	_, err = d.api.get(ctx, deckAPI+"/boards", nil, "")
	return probed(Account{Login: uid}, err)
}

func (d *deckClient) boards(ctx context.Context) ([]int, error) {
	resp, err := d.api.get(ctx, deckAPI+"/boards", nil, "")
	if err != nil {
		return nil, err
	}
	var raw []struct {
		ID        int   `json:"id"`
		Archived  bool  `json:"archived"`
		DeletedAt int64 `json:"deletedAt"`
	}
	if json.Unmarshal(resp.body, &raw) != nil {
		return nil, &Error{ReasonInvalidAnswer}
	}
	var ids []int
	for _, b := range raw {
		if !b.Archived && b.DeletedAt == 0 && b.ID > 0 {
			ids = append(ids, b.ID)
		}
	}
	slices.Sort(ids)
	return ids, nil
}

func (d *deckClient) stacks(ctx context.Context, board int, archived bool) ([]deckCard, error) {
	path := deckAPI + "/boards/" + strconv.Itoa(board) + "/stacks"
	if archived {
		path += "/archived"
	}
	resp, err := d.api.get(ctx, path, nil, "")
	if err != nil {
		return nil, err
	}
	var raw []struct {
		Cards []deckCard `json:"cards"`
	}
	if json.Unmarshal(resp.body, &raw) != nil {
		return nil, &Error{ReasonInvalidAnswer}
	}
	var out []deckCard
	for _, s := range raw {
		out = append(out, s.Cards...)
	}
	return out, nil
}

func (d *deckClient) List(ctx context.Context, r Request) (*Page, error) {
	uid, err := d.user(ctx)
	if err != nil {
		return nil, err
	}
	p := &Page{}
	var board int
	if r.Repo != "" {
		board, _ = strconv.Atoi(r.Repo)
	} else {
		ids, err := d.boards(ctx)
		if err != nil {
			return nil, err
		}
		n := max(r.Page, 1)
		if n > len(ids) {
			return p, nil
		}
		board, p.More = ids[n-1], n < len(ids)
	}
	cards, err := d.stacks(ctx, board, false)
	if err != nil {
		return nil, err
	}
	if r.All {
		archived, err := d.stacks(ctx, board, true)
		if err != nil {
			return nil, err
		}
		cards = append(cards, archived...)
	}
	for _, c := range cards {
		mine := slices.ContainsFunc(c.AssignedUsers, func(a deckAssignment) bool { return a.Participant.UID == uid })
		if !mine || c.ID <= 0 || c.DeletedAt != 0 {
			continue
		}
		updated := c.LastModified * 1000
		if r.Since > 0 && updated < r.Since-1000 {
			continue
		}
		done := len(c.Done) > 0 && string(c.Done) != "null" && string(c.Done) != "false"
		if !r.All && (c.Archived || done) {
			continue
		}
		is := Issue{Key: fmt.Sprintf("%d#%d", board, c.ID), Title: c.Title, Body: c.Description,
			URL: fmt.Sprintf("%s/index.php/apps/deck/board/%d/card/%d", d.host, board, c.ID), State: Open, UpdatedAt: updated}
		if c.Archived || done {
			is.State, is.ClosedAt = Closed, updated
		}
		for _, l := range c.Labels {
			is.Labels = append(is.Labels, l.Title)
		}
		p.Issues = append(p.Issues, is)
	}
	return p, nil
}
