package supporterd

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/outbound"
)

const (
	platformTimeout = 15 * time.Second
	maxAnswer       = 4 << 20
	maxPages        = 1_000
	userAgent       = "opentodo-supporter"
)

func platformClient() *http.Client {
	return &http.Client{Timeout: platformTimeout, Transport: outbound.OperatorTransport(), CheckRedirect: outbound.SameHostRedirects(0)}
}

// ask sends req and reads the JSON answer into v. An error never carries the
// answer or the address asked, which can name a person.
func ask(c *http.Client, req *http.Request, v any) (int, error) {
	req.Header.Set("Accept", "application/json")
	req.Header.Set("User-Agent", userAgent)
	res, err := c.Do(req)
	if err != nil {
		return 0, errUnavailable
	}
	defer res.Body.Close()
	if res.StatusCode/100 != 2 {
		return res.StatusCode, errUnavailable
	}
	if v == nil {
		return res.StatusCode, nil
	}
	if json.NewDecoder(io.LimitReader(res.Body, maxAnswer)).Decode(v) != nil {
		return res.StatusCode, errUnavailable
	}
	return res.StatusCode, nil
}

// Person is who signed in with GitHub.
type Person struct {
	NodeID string `json:"node_id"`
	ID     int64  `json:"id"`
}

// GitHub signs people in, asking for no scope, and asks GitHub, as the
// maintainer, whether one of them has ever sponsored.
type GitHub struct {
	ClientID, ClientSecret string
	// Token is the maintainer's: a classic token with read:user.
	Token string
	// Site and API are https://github.com and https://api.github.com, or a test's.
	Site, API string
	client    *http.Client
}

// NewGitHub returns the client of GitHub itself.
func NewGitHub(clientID, clientSecret, token string) *GitHub {
	return &GitHub{ClientID: clientID, ClientSecret: clientSecret, Token: token, Site: "https://github.com", API: "https://api.github.com", client: platformClient()}
}

func (g *GitHub) authorizeURL(redirect, state, verifier string) string {
	sum := sha256.Sum256([]byte(verifier))
	return g.Site + "/login/oauth/authorize?" + url.Values{"client_id": {g.ClientID}, "redirect_uri": {redirect}, "state": {state},
		"code_challenge": {base64.RawURLEncoding.EncodeToString(sum[:])}, "code_challenge_method": {"S256"}}.Encode()
}

// identify turns the code of a sign-in into who the person is. The token that
// GitHub gives for it is withdrawn at once.
func (g *GitHub) identify(ctx context.Context, code, redirect, verifier string) (*Person, error) {
	form := url.Values{"client_id": {g.ClientID}, "client_secret": {g.ClientSecret}, "code": {code}, "redirect_uri": {redirect}, "code_verifier": {verifier}}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, g.Site+"/login/oauth/access_token", strings.NewReader(form.Encode()))
	if err != nil {
		return nil, errUnavailable
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	var tok struct {
		AccessToken string `json:"access_token"`
	}
	if _, err := ask(g.client, req, &tok); err != nil || tok.AccessToken == "" {
		return nil, errUnavailable
	}
	defer g.withdraw(tok.AccessToken)
	if req, err = http.NewRequestWithContext(ctx, http.MethodGet, g.API+"/user", nil); err != nil {
		return nil, errUnavailable
	}
	req.Header.Set("Authorization", "Bearer "+tok.AccessToken)
	var p Person
	if _, err := ask(g.client, req, &p); err != nil || p.NodeID == "" || p.ID == 0 {
		return nil, errUnavailable
	}
	return &p, nil
}

func (g *GitHub) withdraw(token string) {
	ctx, cancel := context.WithTimeout(context.Background(), platformTimeout)
	defer cancel()
	body, err := json.Marshal(map[string]string{"access_token": token})
	if err != nil {
		return
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodDelete, g.API+"/applications/"+url.PathEscape(g.ClientID)+"/token", bytes.NewReader(body))
	if err != nil {
		return
	}
	req.SetBasicAuth(g.ClientID, g.ClientSecret)
	_, _ = ask(g.client, req, nil)
}

// The sponsorship from this person to the token's owner, past ones included.
const sponsorQuery = `query($id: ID!) { node(id: $id) { ... on User { sponsorshipForViewerAsSponsorable(activeOnly: false) { createdAt } } } }`

func (g *GitHub) supported(ctx context.Context, nodeID string) (Supported, error) {
	body, err := json.Marshal(map[string]any{"query": sponsorQuery, "variables": map[string]string{"id": nodeID}})
	if err != nil {
		return Supported{}, err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, g.API+"/graphql", bytes.NewReader(body))
	if err != nil {
		return Supported{}, errUnavailable
	}
	req.Header.Set("Authorization", "Bearer "+g.Token)
	req.Header.Set("Content-Type", "application/json")
	var out struct {
		Data struct {
			Node *struct {
				Sponsorship *struct {
					CreatedAt time.Time `json:"createdAt"`
				} `json:"sponsorshipForViewerAsSponsorable"`
			} `json:"node"`
		} `json:"data"`
		Errors []json.RawMessage `json:"errors"`
	}
	// GitHub answers a refused query with 200 and errors: that is not a "no".
	if _, err := ask(g.client, req, &out); err != nil || len(out.Errors) > 0 || out.Data.Node == nil {
		return Supported{}, errUnavailable
	}
	if out.Data.Node.Sponsorship == nil {
		return Supported{}, nil
	}
	return Supported{Since: out.Data.Node.Sponsorship.CreatedAt}, nil
}

// Coffee reads who supported on Buy Me a Coffee, with the maintainer's
// read-only token. The platform has no question for one address, so the list
// is read page by page and only the wanted addresses are kept.
type Coffee struct {
	Token string
	// API is https://developers.buymeacoffee.com/api/v1, or a test's.
	API    string
	client *http.Client
	// pause is between two pages: the platform allows 60 requests a minute.
	pause time.Duration
}

// NewCoffee returns the client of Buy Me a Coffee itself.
func NewCoffee(token string) *Coffee {
	return &Coffee{Token: token, API: "https://developers.buymeacoffee.com/api/v1", client: platformClient(), pause: 1200 * time.Millisecond}
}

type coffeeRow struct {
	PayerEmail   string          `json:"payer_email"`
	SupportEmail string          `json:"support_email"`
	SupportedOn  string          `json:"support_created_on"`
	MemberSince  string          `json:"subscription_created_on"`
	Refunded     json.RawMessage `json:"is_refunded"`
}

// supported returns those of the wanted addresses (in foldEmail's form) that
// paid, with their first payment. A refunded coffee does not count.
func (c *Coffee) supported(ctx context.Context, wanted map[string]bool) (map[string]Supported, error) {
	found := map[string]Supported{}
	for _, list := range []string{"supporters?", "subscriptions?status=all&"} {
		for page := 1; ; page++ {
			if page > maxPages {
				return nil, errUnavailable
			}
			select {
			case <-ctx.Done():
				return nil, errUnavailable
			case <-time.After(c.pause):
			}
			req, err := http.NewRequestWithContext(ctx, http.MethodGet, fmt.Sprintf("%s/%spage=%d", c.API, list, page), nil)
			if err != nil {
				return nil, errUnavailable
			}
			req.Header.Set("Authorization", "Bearer "+c.Token)
			var out struct {
				Data     []coffeeRow `json:"data"`
				LastPage int         `json:"last_page"`
			}
			status, err := ask(c.client, req, &out)
			if status == http.StatusNotFound { // no row of this kind
				break
			}
			if err != nil {
				return nil, err
			}
			for _, r := range out.Data {
				if truthy(r.Refunded) {
					continue
				}
				day, err := time.Parse(time.DateTime, r.SupportedOn+r.MemberSince) // a row has one of the two
				if err != nil {
					return nil, errUnavailable
				}
				for _, address := range []string{r.PayerEmail, r.SupportEmail} {
					address = strings.TrimSpace(address)
					e := foldEmail(address)
					if have, ok := found[e]; wanted[e] && (!ok || day.Before(have.Since)) {
						found[e] = Supported{Since: day, Email: address}
					}
				}
			}
			if len(out.Data) == 0 || page >= out.LastPage {
				break
			}
		}
	}
	return found, nil
}

// truthy reads the platform's yes, written as 1, "1" or true.
func truthy(v json.RawMessage) bool {
	s := strings.Trim(string(v), `"`)
	n, err := strconv.Atoi(s)
	return s == "true" || err == nil && n != 0
}
