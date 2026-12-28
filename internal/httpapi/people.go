package httpapi

import (
	"encoding/json"
	"net/http"
	"slices"

	"github.com/OpenTodoApp/opentodo/internal/persons"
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

// personNamed refuses to create a person without a name.
func personNamed(w http.ResponseWriter, body map[string]json.RawMessage) bool {
	if _, has := body["name"]; has {
		return true
	}
	writeError(w, http.StatusBadRequest, "invalid_input", "person.name is required")
	return false
}

// momentOK checks the fields of a moment to be written (people-diary D1), with
// the refusal answered. existing is nil on create; who was in it may stay, also
// when they are no longer kept.
func (s *Server) momentOK(w http.ResponseWriter, r *http.Request, body map[string]json.RawMessage, existing opsync.Entity) bool {
	kept := persons.MomentPeople(existing)
	if _, has := body["person_ids"]; has {
		people, err := s.sync.List(r.Context(), userFrom(r.Context()).ID, "person", false)
		if err != nil {
			s.internal(w, err)
			return false
		}
		for _, p := range people {
			kept = append(kept, p.String("id"))
		}
	}
	if msg := persons.CheckMoment(body, existing == nil, s.now(), func(id string) bool { return slices.Contains(kept, id) }); msg != "" {
		writeError(w, http.StatusBadRequest, "invalid_input", "moment."+msg)
		return false
	}
	return true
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
