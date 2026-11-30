package calfeed

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"testing"
)

// TestFetchStatusPinned pins the reason of a feed's refusing answer: every
// status but 200 and 304 is http_<status>, Retry-After or not.
func TestFetchStatusPinned(t *testing.T) {
	f := localFetcher()
	for _, status := range []int{204, 400, 401, 403, 404, 410, 429, 500, 503} {
		srv := serve(t, func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Retry-After", "60")
			w.WriteHeader(status)
		})
		_, err := f.Fetch(context.Background(), &Subscription{URL: srv.URL})
		var fe *FetchError
		if !errors.As(err, &fe) || fe.Reason != fmt.Sprintf("http_%d", status) {
			t.Errorf("%d: err = %v", status, err)
		}
	}
}
