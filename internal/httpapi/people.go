package httpapi

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"time"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// The tasks open with a person (OpenSpec change people, design D4): reading them
// by group, and putting a task in a group or taking it off, with the rules the
// app uses. A person itself is a collection row (/api/v1/people). Session and
// full tokens only: an assistant uses the MCP tools, behind the user's switch.

func (s *Server) registerPeopleRoutes(mux *routes) {
	calsyncOn := switchGate(s.calsyncOn, "calendar_sync_disabled", "the server owner has not enabled calendar sync")
	mux.handle("POST /api/v1/people/contacts", signedIn.Recent().FullTokens().DemoDenied(), calsyncOn(s.handlePeopleContacts))
	mux.handle("GET /api/v1/people/{id}/tasks", signedIn.FullTokens(), s.handlePersonTasks)
	mux.handle("PUT /api/v1/people/{id}/tasks/{task}", signedIn.FullTokens(), s.handleLinkPersonTask)
	mux.handle("DELETE /api/v1/people/{id}/tasks/{task}", signedIn.FullTokens(), s.handleUnlinkPersonTask)
}

// personNamed refuses to create a person or a circle without a name.
func personNamed(w http.ResponseWriter, entity string, body map[string]json.RawMessage) bool {
	if _, has := body["name"]; has {
		return true
	}
	writeError(w, http.StatusBadRequest, "invalid_input", entity+".name is required")
	return false
}

// checkPerson refuses a day in touch that is still ahead everywhere on earth, and
// a circle the user does not have. One since deleted may stay in the list: it is
// ignored.
func (s *Server) checkPerson(ctx context.Context, uid string, body map[string]json.RawMessage) (string, error) {
	var on string
	if json.Unmarshal(body["heard_on"], &on) == nil && on > s.now().UTC().Add(14*time.Hour).Format(time.DateOnly) {
		return "person.heard_on must not be in the future", nil
	}
	var ids []string
	if json.Unmarshal(body["circle_ids"], &ids) != nil {
		return "", nil // absent, or refused by its kind
	}
	for _, id := range ids {
		c, err := s.sync.Get(ctx, uid, "circle", id)
		if err != nil {
			return "", err
		}
		if c == nil {
			return fmt.Sprintf("person.circle_ids references unknown circle %q", id), nil
		}
	}
	return "", nil
}

func (s *Server) handlePersonTasks(w http.ResponseWriter, r *http.Request) {
	out, err := s.agentTools.PersonTasks(r.Context(), userFrom(r.Context()).ID, r.PathValue("id"), r.URL.Query().Get("timezone"))
	if err != nil {
		s.writeAgentError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, out)
}

func (s *Server) handleLinkPersonTask(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Group string `json:"group"`
	}
	if err := readJSON(r, &in); err != nil {
		badBody(w, err)
		return
	}
	if in.Group != "waiting" && in.Group != "talk" && in.Group != "about" {
		writeError(w, http.StatusBadRequest, "invalid_input", "group: must be waiting, talk or about")
		return
	}
	s.linkPersonTask(w, r, in.Group)
}

func (s *Server) handleUnlinkPersonTask(w http.ResponseWriter, r *http.Request) {
	s.linkPersonTask(w, r, "none")
}

func (s *Server) linkPersonTask(w http.ResponseWriter, r *http.Request, group string) {
	ctx, uid, person := r.Context(), userFrom(r.Context()).ID, r.PathValue("id")
	encrypted, err := s.keys().Enabled(ctx, uid)
	if err != nil {
		s.internal(w, err)
		return
	}
	cs, err := s.agentTools.PlanPersonLink(ctx, uid, person, r.PathValue("task"), group, encrypted)
	if err != nil {
		s.writeAgentError(w, err)
		return
	}
	ts := s.opTS()
	var ops []opsync.Op
	for _, c := range cs {
		ops = append(ops, fieldOps(c.Entity, c.EntityID, c.Patch, ts)...)
	}
	if len(ops) > 0 {
		if _, ok := s.applyREST(w, ctx, uid, ops, "", collectionRefusals); !ok {
			return
		}
	}
	s.handlePersonTasks(w, r)
}
