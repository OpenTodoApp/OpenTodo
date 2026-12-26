package httpapi

import (
	"errors"
	"net/http"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/audit"
	"github.com/OpenTodoApp/opentodo/internal/rules"
)

// Routine addresses (OpenSpec change routine-webhook-trigger): a routine whose
// trigger is `webhook` runs when an app posts to its secret address. The
// secret is the credential (design D3, D4); managing it needs a recent
// sign-in because the address outlives the session that made it (D5).

// hookCallsPerHour caps the calls of one address (design D4).
const hookCallsPerHour = 60

// maxIdempotencyKey bounds the Idempotency-Key header of a call.
const maxIdempotencyKey = 64

func (s *Server) registerRoutineHookRoutes(mux *routes) {
	s.hookLimiter = s.limit("routine.hook", hookCallsPerHour, time.Hour)
	manage := signedIn.FullTokens().DemoDenied()
	mux.handle("GET /api/v1/rules/{id}/hook", manage, s.handleGetRoutineHook)
	mux.handle("POST /api/v1/rules/{id}/hook", manage.Recent(), s.handleMakeRoutineHook)
	mux.handle("DELETE /api/v1/rules/{id}/hook", manage.Recent(), s.handleRemoveRoutineHook)
	mux.handle("POST /api/v1/hooks/{secret}", public("apps run a routine by calling its address; the secret in the address is the credential").DemoDenied(), s.handleCallRoutineHook)
}

// hookRule answers unless the caller may manage the address of the routine
// in the path; it reports whether the routine's trigger is a webhook.
func (s *Server) hookRule(w http.ResponseWriter, r *http.Request) (isHook, ok bool) {
	if s.rules == nil {
		writeError(w, http.StatusNotFound, "not_found", "routine not found")
		return false, false
	}
	isHook, err := s.rules.HookRule(r.Context(), userFrom(r.Context()).ID, r.PathValue("id"))
	if err != nil {
		s.routineError(w, err)
		return false, false
	}
	return isHook, true
}

func (s *Server) handleGetRoutineHook(w http.ResponseWriter, r *http.Request) {
	if _, ok := s.hookRule(w, r); !ok {
		return
	}
	h, err := s.rules.Store.Hook(r.Context(), r.PathValue("id"))
	if err != nil {
		s.internal(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"hook": h})
}

func (s *Server) handleMakeRoutineHook(w http.ResponseWriter, r *http.Request) {
	isHook, ok := s.hookRule(w, r)
	if !ok {
		return
	}
	if !isHook {
		writeError(w, http.StatusBadRequest, "not_webhook", rules.ErrNotWebhook.Error())
		return
	}
	uid, id := userFrom(r.Context()).ID, r.PathValue("id")
	had, err := s.rules.Store.Hook(r.Context(), id)
	if err != nil {
		s.internal(w, err)
		return
	}
	secret, h, err := s.rules.Store.MakeHook(r.Context(), id, uid)
	if err != nil {
		s.internal(w, err)
		return
	}
	if had != nil {
		s.audit.Record(r.Context(), audit.RoutineHookRotated(uid, id))
	} else {
		s.audit.Record(r.Context(), audit.RoutineHookCreated(uid, id))
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusCreated, map[string]any{"hook": h, "url": s.publicOrigin(r) + "/api/v1/hooks/" + secret})
}

func (s *Server) handleRemoveRoutineHook(w http.ResponseWriter, r *http.Request) {
	if _, ok := s.hookRule(w, r); !ok {
		return
	}
	uid, id := userFrom(r.Context()).ID, r.PathValue("id")
	removed, err := s.rules.Store.RemoveHook(r.Context(), id)
	if err != nil {
		s.internal(w, err)
		return
	}
	if removed {
		s.audit.Record(r.Context(), audit.RoutineHookRemoved(uid, id))
	}
	w.WriteHeader(http.StatusNoContent)
}

// handleCallRoutineHook runs the routine of an address (design D3). The body
// is never read; the answer names the run and its outcome, nothing else.
func (s *Server) handleCallRoutineHook(w http.ResponseWriter, r *http.Request) {
	publicHeaders(w)
	ip := clientIP(r)
	// An address that used up its guesses learns nothing, not even from a right one.
	if s.publicLinkLimiter.blocked(ip) {
		w.Header().Set("Retry-After", "60")
		writeError(w, http.StatusTooManyRequests, "rate_limited", "too many attempts, try again later")
		return
	}
	notFound := func() {
		// Guessing addresses costs as much as guessing a public link (10 misses a minute).
		s.publicLinkLimiter.allow(ip)
		writeError(w, http.StatusNotFound, "not_found", rules.ErrHookInvalid.Error())
	}
	key := r.Header.Get("Idempotency-Key")
	if len(key) > maxIdempotencyKey {
		writeError(w, http.StatusBadRequest, "invalid_input", "Idempotency-Key must be at most 64 characters")
		return
	}
	secret := r.PathValue("secret")
	if s.rules == nil {
		notFound()
		return
	}
	res, err := s.rules.RunHook(r.Context(), secret, key, s.hookLimiter.allow)
	switch {
	case errors.Is(err, rules.ErrHookInvalid):
		notFound()
	case errors.Is(err, rules.ErrHookLimited):
		w.Header().Set("Retry-After", "3600")
		writeError(w, http.StatusTooManyRequests, "rate_limited", err.Error())
	case errors.Is(err, rules.ErrRoutineOff):
		writeError(w, http.StatusConflict, "routine_off", err.Error())
	case err != nil:
		s.routineError(w, err)
	default:
		writeJSON(w, http.StatusOK, map[string]any{"run_id": res.Run.RunID, "outcome": res.Run.Outcome})
	}
}
