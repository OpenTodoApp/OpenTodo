package httpapi

import (
	"encoding/json"
	"errors"
	"net/http"

	"github.com/OpenTodoApp/opentodo/internal/supporter"
)

// The supporter's badge (OpenSpec change supporting-member, design D4). The key
// is made by badges.open-todo.app and checked here with the project's public
// key; nobody is asked. The badge itself is user_prefs.supporter.

func (s *Server) registerSupporterRoutes(mux *routes) {
	mux.handle("GET /api/v1/supporter", signedIn.SessionOnly(), s.getSupporter)
	mux.handle("PUT /api/v1/supporter", signedIn.SessionOnly().DemoDenied(), s.putSupporter)
}

// getSupporter answers the account's code, which Support OpenTodo carries: it
// says for whom the key is made, and nothing else. It is empty when this version
// trusts no key: the app then offers no badge that could not be added.
func (s *Server) getSupporter(w http.ResponseWriter, r *http.Request) {
	account := ""
	if s.sync.SupporterKeysTrusted() {
		account = supporter.AccountCode(userFrom(r.Context()).ID)
	}
	writeJSON(w, http.StatusOK, map[string]string{"account": account})
}

func (s *Server) putSupporter(w http.ResponseWriter, r *http.Request) {
	uid := userFrom(r.Context()).ID
	var in struct {
		Key string `json:"key"`
	}
	if err := readJSON(r, &in); err != nil {
		badBody(w, err)
		return
	}
	if !s.supporterLimiter.allow(uid) {
		writeError(w, http.StatusTooManyRequests, "rate_limited", "too many keys; try again later")
		return
	}
	b, err := s.sync.CheckSupporterKey(in.Key, uid)
	switch {
	case errors.Is(err, supporter.ErrOtherAccount):
		writeError(w, http.StatusBadRequest, "supporter_other_account", err.Error())
		return
	case err != nil:
		writeError(w, http.StatusBadRequest, "supporter_key_invalid", err.Error())
		return
	}
	prefs, err := s.sync.Get(r.Context(), uid, "user_prefs", "me")
	if err != nil {
		s.internal(w, err)
		return
	}
	if string(prefs["supporter"]) != string(mustJSON(in.Key)) {
		ops := fieldOps("user_prefs", "me", map[string]json.RawMessage{"supporter": mustJSON(in.Key)}, s.opTS())
		if _, ok := s.applyREST(w, r.Context(), uid, ops, "", nil); !ok {
			return
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{"year": b.Year, "day": b.Day, "stamps": append([]string{}, b.Stamps...)})
}
