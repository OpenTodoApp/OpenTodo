package httpapi

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/OpenTodoApp/opentodo/internal/agenttools"
	"github.com/OpenTodoApp/opentodo/internal/e2ee"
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
	mux.handle("GET /api/v1/people/same", signedIn.FullTokens(), s.handleSamePeople)
	mux.handle("POST /api/v1/people/{id}/merge", signedIn.FullTokens(), s.handleMergePeople)
	mux.handle("GET /api/v1/people/{id}/tasks", signedIn.FullTokens(), s.handlePersonTasks)
	mux.handle("PUT /api/v1/people/{id}/tasks/{task}", signedIn.FullTokens(), s.handleLinkPersonTask)
	mux.handle("DELETE /api/v1/people/{id}/tasks/{task}", signedIn.FullTokens(), s.handleUnlinkPersonTask)
	mux.handle("GET /api/v1/people/{id}/reminders", signedIn.FullTokens(), s.handlePersonReminders)
	mux.handle("PUT /api/v1/people/{id}/reminders", signedIn.FullTokens(), s.handleSetPersonReminder)
	mux.handle("DELETE /api/v1/people/{id}/reminders", signedIn.FullTokens(), s.handleDeletePersonReminder)
	mux.handle("GET /api/v1/people/{id}/ties", signedIn.FullTokens(), s.handlePersonTies)
	mux.handle("PUT /api/v1/people/{id}/ties/{other}", signedIn.FullTokens(), s.handleTiePeople)
	mux.handle("DELETE /api/v1/people/{id}/ties/{other}", signedIn.FullTokens(), s.handleUntiePeople)
	mux.handle("GET /api/v1/people/{id}/history", signedIn.FullTokens(), s.handlePersonHistory)
	mux.handle("POST /api/v1/people/{id}/history", signedIn.FullTokens(), s.handleNotePersonDay)
	mux.handle("PATCH /api/v1/people/{id}/history/{line}", signedIn.FullTokens(), s.handlePersonLine)
	mux.handle("DELETE /api/v1/people/{id}/history/{line}", signedIn.FullTokens(), s.handleDeletePersonLine)
}

// personNamed refuses to create a person or a circle without a name.
func personNamed(w http.ResponseWriter, entity string, body map[string]json.RawMessage) bool {
	if _, has := body["name"]; has {
		return true
	}
	writeError(w, http.StatusBadRequest, "invalid_input", entity+".name is required")
	return false
}

// latestDay is the last day that has come somewhere on earth.
func (s *Server) latestDay() string { return s.now().UTC().Add(14 * time.Hour).Format(time.DateOnly) }

// checkPerson refuses a day in touch that is still ahead everywhere on earth, a
// rhythm that is no number of days, a place too long, a time zone that is none, and
// a circle the user does not have. One since deleted may stay in the list: it is
// ignored.
func (s *Server) checkPerson(ctx context.Context, uid string, body map[string]json.RawMessage) (string, error) {
	var on string
	if json.Unmarshal(body["heard_on"], &on) == nil && on > s.latestDay() {
		return "person.heard_on must not be in the future", nil
	}
	var died string
	if json.Unmarshal(body["died_on"], &died) == nil && !e2ee.IsCiphertext(died) && !persons.DiedOK(died) {
		return "person.died_on must be a day as YYYY-MM-DD, a year, yes when it is not known, or empty", nil
	}
	var every *float64
	if json.Unmarshal(body["every"], &every) == nil && every != nil && !persons.EveryOK(*every) {
		return fmt.Sprintf("person.every must be a whole number of days from 0 to %d, or null for as their circles", persons.MaxEvery), nil
	}
	var place, zone string
	if json.Unmarshal(body["lives_in"], &place) == nil && utf8.RuneCountInString(place) > opsync.MaxPersonPlace && !e2ee.IsCiphertext(place) {
		return fmt.Sprintf("person.lives_in must be at most %d characters", opsync.MaxPersonPlace), nil
	}
	if json.Unmarshal(body["timezone"], &zone) == nil && !e2ee.IsCiphertext(zone) && !persons.ZoneOK(zone) {
		return "person.timezone must be an IANA time zone such as Europe/Lisbon, or empty", nil
	}
	var card string
	if json.Unmarshal(body["card"], &card) == nil && len(card) > opsync.MaxPersonCard && !e2ee.IsCiphertext(card) {
		return fmt.Sprintf("person.card must be at most %d bytes", opsync.MaxPersonCard), nil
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
	if !slices.Contains(persons.Roles, persons.Role(in.Group)) {
		writeError(w, http.StatusBadRequest, "invalid_input", "group: must be waiting, talk, about, lent or borrowed")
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
	if s.applyPeople(w, ctx, uid, cs) {
		s.handlePersonTasks(w, r)
	}
}

// applyPeople writes a plan about people; false when the refusal is answered.
func (s *Server) applyPeople(w http.ResponseWriter, ctx context.Context, uid string, cs agenttools.ChangeSet) bool {
	ts := s.opTS()
	var ops []opsync.Op
	for _, c := range cs {
		ops = append(ops, fieldOps(c.Entity, c.EntityID, c.Patch, ts)...)
	}
	if len(ops) == 0 {
		return true
	}
	_, ok := s.applyREST(w, ctx, uid, ops, "", collectionRefusals)
	return ok
}

// The ties between two people (OpenSpec change people-orbit, design D1).

func (s *Server) handlePersonTies(w http.ResponseWriter, r *http.Request) {
	out, err := s.agentTools.PersonTies(r.Context(), userFrom(r.Context()).ID, r.PathValue("id"))
	if err != nil {
		s.writeAgentError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, out)
}

func (s *Server) handleTiePeople(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Kind string `json:"kind"`
	}
	if err := readJSON(r, &in); err != nil {
		badBody(w, err)
		return
	}
	if strings.TrimSpace(in.Kind) == "" {
		writeError(w, http.StatusBadRequest, "invalid_input", "kind is required")
		return
	}
	encrypted, err := s.keys().Enabled(r.Context(), userFrom(r.Context()).ID)
	if err != nil {
		s.internal(w, err)
		return
	}
	if encrypted {
		writeError(w, http.StatusConflict, "encryption_enabled", "this account uses end-to-end encryption: tie people in the app")
		return
	}
	s.tiePeople(w, r, in.Kind)
}

func (s *Server) handleUntiePeople(w http.ResponseWriter, r *http.Request) { s.tiePeople(w, r, "") }

func (s *Server) tiePeople(w http.ResponseWriter, r *http.Request, kind string) {
	ctx, uid := r.Context(), userFrom(r.Context()).ID
	cs, err := s.agentTools.PlanPersonTie(ctx, uid, r.PathValue("id"), r.PathValue("other"), kind)
	if err != nil {
		s.writeAgentError(w, err)
		return
	}
	if s.applyPeople(w, ctx, uid, cs) {
		s.handlePersonTies(w, r)
	}
}

// The days in touch with a person (OpenSpec change people-history, design D4).

func (s *Server) handlePersonHistory(w http.ResponseWriter, r *http.Request) {
	out, err := s.agentTools.PersonHistory(r.Context(), userFrom(r.Context()).ID, r.PathValue("id"))
	if err != nil {
		s.writeAgentError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, out)
}

// personDay reads a day in touch from a request. How and what are the user's own
// words, so an encrypted account's server refuses them.
func (s *Server) personDay(w http.ResponseWriter, r *http.Request) (agenttools.PersonDay, bool) {
	var in agenttools.PersonDay
	if err := readJSON(r, &in); err != nil {
		badBody(w, err)
		return in, false
	}
	if !in.Words() {
		return in, true
	}
	encrypted, err := s.keys().Enabled(r.Context(), userFrom(r.Context()).ID)
	if err != nil {
		s.internal(w, err)
		return in, false
	}
	if encrypted {
		writeError(w, http.StatusConflict, "encryption_enabled", "this account uses end-to-end encryption: give only the day, and say how and what about in the app")
	}
	return in, !encrypted
}

func (s *Server) handleNotePersonDay(w http.ResponseWriter, r *http.Request) {
	in, ok := s.personDay(w, r)
	if !ok {
		return
	}
	line, cs, err := s.agentTools.PlanPersonDay(r.Context(), userFrom(r.Context()).ID, r.PathValue("id"), in, s.latestDay())
	status := http.StatusCreated
	if len(cs) == 0 {
		status = http.StatusOK
	}
	s.applyPersonLine(w, r, line, cs, err, status)
}

func (s *Server) handlePersonLine(w http.ResponseWriter, r *http.Request) {
	if in, ok := s.personDay(w, r); ok {
		s.changePersonLine(w, r, &in)
	}
}

func (s *Server) handleDeletePersonLine(w http.ResponseWriter, r *http.Request) {
	s.changePersonLine(w, r, nil)
}

func (s *Server) changePersonLine(w http.ResponseWriter, r *http.Request, in *agenttools.PersonDay) {
	line, cs, err := s.agentTools.PlanPersonLine(r.Context(), userFrom(r.Context()).ID, r.PathValue("id"), r.PathValue("line"), in, s.latestDay())
	s.applyPersonLine(w, r, line, cs, err, http.StatusOK)
}

func (s *Server) applyPersonLine(w http.ResponseWriter, r *http.Request, line persons.Line, cs agenttools.ChangeSet, err error, status int) {
	if err != nil {
		s.writeAgentError(w, err)
		return
	}
	if s.applyPeople(w, r.Context(), userFrom(r.Context()).ID, cs) {
		writeJSON(w, status, line)
	}
}

// Reminders of a person's days (OpenSpec change people-day-reminders, design
// D4). The server reads the days, so an encrypted account sets them in the app.

func (s *Server) handlePersonReminders(w http.ResponseWriter, r *http.Request) {
	if !s.peopleReadable(w, r) {
		return
	}
	out, err := s.agentTools.PersonReminders(r.Context(), userFrom(r.Context()).ID, r.PathValue("id"))
	if err != nil {
		s.writeAgentError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, out)
}

func (s *Server) handleSetPersonReminder(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Label string `json:"label"`
		Days  *int   `json:"days_before"`
	}
	if err := readJSON(r, &in); err != nil {
		badBody(w, err)
		return
	}
	if in.Days == nil {
		writeError(w, http.StatusBadRequest, "invalid_input", "days_before is required: how many days before the day the reminder comes")
		return
	}
	s.setPersonReminder(w, r, in.Label, in.Days)
}

func (s *Server) handleDeletePersonReminder(w http.ResponseWriter, r *http.Request) {
	s.setPersonReminder(w, r, r.URL.Query().Get("label"), nil)
}

func (s *Server) setPersonReminder(w http.ResponseWriter, r *http.Request, label string, days *int) {
	if !s.peopleReadable(w, r) {
		return
	}
	uid := userFrom(r.Context()).ID
	cs, err := s.agentTools.PlanPersonReminder(r.Context(), uid, r.PathValue("id"), label, days)
	if err != nil {
		s.writeAgentError(w, err)
		return
	}
	if s.applyPeople(w, r.Context(), uid, cs) {
		s.handlePersonReminders(w, r)
	}
}

// Two people who are one (OpenSpec change people-merge, design D5). The server
// reads both, so an encrypted account merges in the app.

func (s *Server) peopleReadable(w http.ResponseWriter, r *http.Request) bool {
	encrypted, err := s.keys().Enabled(r.Context(), userFrom(r.Context()).ID)
	if err != nil {
		s.internal(w, err)
		return false
	}
	if encrypted {
		writeError(w, http.StatusConflict, "encryption_enabled", "this account uses end-to-end encryption: do this in the app")
	}
	return !encrypted
}

func (s *Server) handleSamePeople(w http.ResponseWriter, r *http.Request) {
	if !s.peopleReadable(w, r) {
		return
	}
	out, err := s.agentTools.SamePeople(r.Context(), userFrom(r.Context()).ID)
	if err != nil {
		s.writeAgentError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, out)
}

func (s *Server) handleMergePeople(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Other string `json:"other"`
	}
	if err := readJSON(r, &in); err != nil {
		badBody(w, err)
		return
	}
	if in.Other == "" {
		writeError(w, http.StatusBadRequest, "invalid_input", "other is required: the id of the person who becomes part of this one")
		return
	}
	if !s.peopleReadable(w, r) {
		return
	}
	ctx, uid, keep := r.Context(), userFrom(r.Context()).ID, r.PathValue("id")
	cs, err := s.agentTools.PlanPersonMerge(ctx, uid, keep, in.Other)
	if err != nil {
		s.writeAgentError(w, err)
		return
	}
	if !s.applyPeople(w, ctx, uid, cs) {
		return
	}
	p, err := s.sync.Get(ctx, uid, "person", keep)
	if err != nil {
		s.internal(w, err)
		return
	}
	writeJSON(w, http.StatusOK, p)
}
