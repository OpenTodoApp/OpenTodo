package issues

import (
	"encoding/base64"
	"fmt"
	"net/http"
	"regexp"
	"slices"
	"strings"
)

// Providers (issue-connections; issue-providers adds every one after GitLab).
const (
	GitHub      = "github"
	GitLab      = "gitlab"
	Gitea       = "gitea" // Gitea and Forgejo (Codeberg) share one API
	Jira        = "jira"
	Linear      = "linear"
	Trello      = "trello"
	Redmine     = "redmine"
	OpenProject = "openproject"
	Deck        = "deck" // Nextcloud Deck
	AzureDevOps = "azure"
	ClickUp     = "clickup"
)

// providerInfo is what the rest of the package needs to know of a provider
// besides its client.
type providerInfo struct {
	// apiPath is appended to the host to reach the API.
	apiPath string
	// fixedHost is the only host of a hosted-only service; apiHost replaces it.
	fixedHost, apiHost string
	// repo is the shape of one entry of the repositories scope; repoHint names it.
	repo     *regexp.Regexp
	repoHint string
	// pair: the token is two parts joined by a colon (user or key, secret).
	pair     bool
	noLabels bool
}

var (
	ownerName  = regexp.MustCompile(`^[^/\s?#]+(/[^/\s?#]+)+$`)
	projectKey = regexp.MustCompile(`^[A-Za-z][A-Za-z0-9_]{0,254}$`)
	slug       = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9_.-]{0,254}$`)
	digits     = regexp.MustCompile(`^[0-9]{1,20}$`)
	azureName  = regexp.MustCompile(`^[^/\\?#:*"<>|;$%&{}+=]{1,64}$`)
)

var providers = map[string]providerInfo{
	GitHub:      {apiPath: "/api/v3", repo: ownerName, repoHint: "an owner/name path"},
	GitLab:      {apiPath: "/api/v4", repo: ownerName, repoHint: "a group/project path"},
	Gitea:       {apiPath: "/api/v1", repo: ownerName, repoHint: "an owner/name path"},
	Jira:        {repo: projectKey, repoHint: "a project key such as WEB"},
	Linear:      {fixedHost: "https://linear.app", apiHost: "https://api.linear.app", repo: slug, repoHint: "a team key such as ENG"},
	Trello:      {fixedHost: "https://trello.com", apiHost: "https://api.trello.com", repo: slug, repoHint: "a board id from the board's address"},
	Redmine:     {repo: slug, repoHint: "a project identifier", noLabels: true},
	OpenProject: {apiPath: "/api/v3", repo: slug, repoHint: "a project identifier", noLabels: true},
	Deck:        {repo: digits, repoHint: "a board number from the board's address", pair: true},
	AzureDevOps: {repo: azureName, repoHint: "a project name"},
	ClickUp:     {fixedHost: "https://app.clickup.com", apiHost: "https://api.clickup.com", repo: digits, repoHint: "a list id from the list's address"},
}

// Providers lists the supported providers in a stable order.
func Providers() []string {
	out := make([]string, 0, len(providers))
	for p := range providers {
		out = append(out, p)
	}
	slices.Sort(out)
	return out
}

// CheckRepository reports whether one entry of the repositories scope has the
// provider's shape.
func CheckRepository(provider, r string) error {
	info := providers[provider]
	if info.repo == nil || len(r) > 255 || !info.repo.MatchString(r) {
		return &FieldError{"repositories", fmt.Sprintf("%q is not %s", r, info.repoHint)}
	}
	return nil
}

// CheckToken checks the token's shape for a provider: providers that need a
// user or key besides the secret take them joined by a colon.
func CheckToken(provider, token string) error {
	if !providers[provider].pair && provider != Trello {
		return nil
	}
	a, b, ok := strings.Cut(token, ":")
	if !ok || a == "" || b == "" {
		if provider == Trello {
			return &FieldError{"token", "paste your API key and token joined by a colon: key:token"}
		}
		return &FieldError{"token", "paste your user name and an app password joined by a colon: user:app-password"}
	}
	return nil
}

func basic(user, pass string) string {
	return "Basic " + base64.StdEncoding.EncodeToString([]byte(user+":"+pass))
}

// authFor sets the provider's credentials on a request (design D3).
func authFor(provider, token string) func(h http.Header) {
	switch provider {
	case GitHub:
		return func(h http.Header) {
			h.Set("Accept", "application/vnd.github+json")
			h.Set("Authorization", "Bearer "+token)
			h.Set("X-GitHub-Api-Version", "2022-11-28")
		}
	case GitLab:
		return func(h http.Header) {
			h.Set("Accept", "application/json")
			h.Set("PRIVATE-TOKEN", token)
		}
	case Gitea:
		return func(h http.Header) {
			h.Set("Accept", "application/json")
			h.Set("Authorization", "token "+token)
		}
	case Jira:
		// Jira Cloud: email:API token (Basic). Data Center: a personal access token (Bearer).
		v := "Bearer " + token
		if user, secret, ok := strings.Cut(token, ":"); ok {
			v = basic(user, secret)
		}
		return func(h http.Header) {
			h.Set("Accept", "application/json")
			h.Set("Authorization", v)
		}
	case Linear:
		return func(h http.Header) { h.Set("Authorization", token) }
	case Trello:
		key, tok, _ := strings.Cut(token, ":")
		v := fmt.Sprintf(`OAuth oauth_consumer_key="%s", oauth_token="%s"`, key, tok)
		return func(h http.Header) {
			h.Set("Accept", "application/json")
			h.Set("Authorization", v)
		}
	case Redmine:
		return func(h http.Header) {
			h.Set("Accept", "application/json")
			h.Set("X-Redmine-API-Key", token)
		}
	case OpenProject:
		v := basic("apikey", token)
		return func(h http.Header) {
			h.Set("Accept", "application/hal+json")
			h.Set("Authorization", v)
		}
	case Deck:
		user, secret, _ := strings.Cut(token, ":")
		v := basic(user, secret)
		return func(h http.Header) {
			h.Set("Accept", "application/json")
			h.Set("OCS-APIRequest", "true")
			h.Set("Authorization", v)
		}
	case AzureDevOps:
		v := basic("", token)
		return func(h http.Header) {
			h.Set("Accept", "application/json")
			h.Set("Authorization", v)
		}
	case ClickUp:
		return func(h http.Header) {
			h.Set("Accept", "application/json")
			h.Set("Authorization", token)
		}
	}
	return func(http.Header) {}
}
