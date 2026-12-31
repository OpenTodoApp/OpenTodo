package sync

import (
	"bytes"
	"encoding/json"
	"errors"
	"regexp"
	"slices"
	"strings"
	"unicode/utf8"
)

// A person's apps of the OpenTodo family (OpenSpec change your-apps, design
// D2): user_prefs.apps holds "" or a JSON array of App. web/src/lib/apps.ts
// reads and edits it the same way; both are pinned by web/src/lib/apps.vectors.json.

// MaxApps is how many entries the list holds, the removed ones included.
const MaxApps = 12

// maxAppURL is the longest address, in characters.
const maxAppURL = 500

var (
	// ErrAppInvalid is an app id or an address that breaks the rules.
	ErrAppInvalid = errors.New("app must be 1 to 32 lower-case letters, and url an http or https address without credentials, query or fragment, at most 500 characters")
	// ErrAppsFull is a list with no room for another app.
	ErrAppsFull = errors.New("the list of apps is full")

	appID  = regexp.MustCompile(`^[a-z]{1,32}$`)
	appURL = regexp.MustCompile(`^(?i:(https?)://([\p{L}\p{N}._-]+|\[[0-9a-f:.]+\])(:[0-9]{1,5})?)(/[^\p{C}\p{Z}?#\\]*)?$`)
)

// App is one entry: an app, its address, the token that added it ("" for a
// person) and whether the person removed it. An app that this version does not
// know is kept, so nothing here checks the id against a list.
type App struct {
	App string `json:"app"`
	URL string `json:"url"`
	By  string `json:"by"`
	Off bool   `json:"off,omitempty"`
}

// ParseApps reads a stored value; a malformed one reads as no apps.
func ParseApps(v string) []App {
	var list []App
	if v == "" || json.Unmarshal([]byte(v), &list) != nil {
		return nil
	}
	return list
}

// AppsString is the stored form of list, "" for none.
func AppsString(list []App) string {
	if len(list) == 0 {
		return ""
	}
	var b bytes.Buffer
	enc := json.NewEncoder(&b)
	enc.SetEscapeHTML(false)
	if err := enc.Encode(list); err != nil {
		return ""
	}
	return strings.TrimSuffix(b.String(), "\n")
}

// CleanAppURL is u as the list stores it: scheme and host in lower case,
// without the slashes at its end. ok is false when u is not an address an app
// may have, which also keeps javascript: and data: out.
func CleanAppURL(u string) (string, bool) {
	m := appURL.FindStringSubmatchIndex(u)
	if m == nil || utf8.RuneCountInString(u) > maxAppURL {
		return "", false
	}
	path := len(u)
	if m[8] >= 0 {
		path = m[8]
	}
	return strings.ToLower(u[:path]) + strings.TrimRight(u[path:], "/"), true
}

// ShownApps is the entries to show: not removed, and sound.
func ShownApps(list []App) []App {
	out := []App{}
	for _, a := range list {
		if _, ok := CleanAppURL(a.URL); ok && !a.Off && appID.MatchString(a.App) {
			out = append(out, a)
		}
	}
	return out
}

// PutApp adds the entry of the token by, or brings it up to date: the entry
// with the same app and address first (a new token of the same app), then the
// one the token added before (a new address). A removed entry stays removed.
func PutApp(list []App, app, url, by string) ([]App, error) {
	url, ok := CleanAppURL(url)
	if !ok || !appID.MatchString(app) {
		return nil, ErrAppInvalid
	}
	out := slices.Clone(list)
	mine := slices.IndexFunc(out, func(a App) bool { return a.By == by })
	same := slices.IndexFunc(out, func(a App) bool { return a.App == app && a.URL == url })
	switch {
	case same >= 0:
		out[same].By = by
		if mine >= 0 && mine != same {
			out = slices.Delete(out, mine, mine+1)
		}
	case mine >= 0:
		out[mine].App, out[mine].URL = app, url
	default:
		return withRoom(out, App{App: app, URL: url, By: by})
	}
	return out, nil
}

// withRoom appends a; in a full list it takes the place of the oldest removed entry.
func withRoom(list []App, a App) ([]App, error) {
	if len(list) >= MaxApps {
		i := slices.IndexFunc(list, func(x App) bool { return x.Off })
		if i < 0 {
			return nil, ErrAppsFull
		}
		list = slices.Delete(list, i, i+1)
	}
	return append(list, a), nil
}

// DropApp is list without the entry the token by added; one the person removed
// stays, so the app does not come back with its next token.
func DropApp(list []App, by string) []App {
	return slices.DeleteFunc(slices.Clone(list), func(a App) bool { return a.By == by && !a.Off })
}
