package httpapi

import (
	"context"
	"errors"
	"net/http"

	"github.com/OpenTodoApp/opentodo/internal/mcpoauth"
)

// grantFlow is what MCP OAuth and app sign-in answer differently in the token
// steps they share: how an invalid_grant is written, and its wording when the
// refresh token was already used, when the grant is gone, and when the swap
// cannot succeed.
type grantFlow struct {
	invalidGrant       func(w http.ResponseWriter, description string)
	reused, gone, lost string
}

var (
	mcpGrantFlow = grantFlow{
		invalidGrant: func(w http.ResponseWriter, d string) { oauthError(w, http.StatusBadRequest, "invalid_grant", d) },
		reused:       "the refresh token was already used; authorize again",
		gone:         "the grant was revoked or has expired; authorize again",
		lost:         "the grant was revoked or changed while this request ran; authorize again",
	}
	appGrantFlow = grantFlow{
		invalidGrant: func(w http.ResponseWriter, d string) { writeError(w, http.StatusBadRequest, "invalid_grant", d) },
		reused:       "the refresh token was already used; sign in again",
		gone:         "the refresh token is unknown, revoked or was already used; sign in again",
		lost:         "the sign-in was revoked while this request ran; sign in again",
	}
)

// oauthSwapAttempts bounds how often swapAccess re-reads a grant that another
// request changed between its read and its swap.
const oauthSwapAttempts = 3

// swapAccess puts minted, an access token just created for userID, on a grant
// in place of held, the token the grant held when the request read it, and
// deletes held. swap(previous, next) puts next on the grant only while the
// grant still holds previous; when a concurrent refresh got there first,
// reread reads the grant's token again (false when the grant is gone or no
// longer usable) and the swap is retried. Otherwise minted is deleted and the
// client answered. Every token is deleted as userID's: a grant never changes
// owner, and one deleted meanwhile has no owner left to read. The deletes
// outlive a client that hung up, so a token never stays behind.
func (s *Server) swapAccess(ctx context.Context, w http.ResponseWriter, f grantFlow, userID, held, minted string,
	swap func(previous, next string) (bool, error), reread func() (held string, ok bool)) bool {
	cleanup := context.WithoutCancel(ctx)
	for range oauthSwapAttempts {
		swapped, err := swap(held, minted)
		if err != nil {
			_ = s.auth.DeleteToken(cleanup, userID, minted)
			s.internal(w, err)
			return false
		}
		if swapped {
			if held != "" {
				_ = s.auth.DeleteToken(cleanup, userID, held)
			}
			return true
		}
		var ok bool
		if held, ok = reread(); !ok {
			break
		}
	}
	_ = s.auth.DeleteToken(cleanup, userID, minted)
	f.invalidGrant(w, f.lost)
	return false
}

// rotateRefresh rotates a grant's refresh token and returns the new one. When
// another request exchanged the token between the read and the rotation, the
// same token was presented twice and revokeReused ends the grant (RFC 6819
// §5.2.2.3). It answers the client whenever it reports false.
func (s *Server) rotateRefresh(w http.ResponseWriter, f grantFlow, rotate func() (string, error), revokeReused func()) (string, bool) {
	next, err := rotate()
	switch {
	case errors.Is(err, mcpoauth.ErrReused):
		revokeReused()
		f.invalidGrant(w, f.reused)
	case errors.Is(err, mcpoauth.ErrNotFound), errors.Is(err, mcpoauth.ErrRevoked):
		f.invalidGrant(w, f.gone)
	case err != nil:
		s.internal(w, err)
	default:
		return next, true
	}
	return "", false
}
