package vault

import (
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
)

// The token and the ops never follow a redirect to another address.
func TestTransportFollowsNoRedirect(t *testing.T) {
	followed := false
	other := httptest.NewServer(http.HandlerFunc(func(http.ResponseWriter, *http.Request) { followed = true }))
	defer other.Close()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.Redirect(w, r, other.URL+r.URL.Path, http.StatusTemporaryRedirect)
	}))
	defer srv.Close()
	tr := &HTTPTransport{URL: srv.URL, Token: "secret"}
	_, exchange := tr.Exchange(t.Context(), Request{})
	for name, err := range map[string]error{"exchange": exchange, "events": tr.Events(t.Context(), "d", nil)} {
		if he, ok := errors.AsType[*HTTPError](err); !ok || he.Status != http.StatusTemporaryRedirect {
			t.Errorf("%s: %v, want the redirect as the answer", name, err)
		}
	}
	if followed {
		t.Error("the request followed the redirect")
	}
}
