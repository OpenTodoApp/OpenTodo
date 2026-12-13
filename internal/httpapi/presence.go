package httpapi

// Who is in a note, and where (OpenSpec change notes-presence). A device with a
// note open says so every few seconds and whenever its caret moves; the server
// keeps that in memory only (a process restart forgets it, which is harmless),
// and tells the other people in the note through their live-update stream. The
// state is the client's: a caret position and a few characters around it, at
// most 1 KB. Nothing is stored, logged or audited.

import (
	"encoding/json"
	"fmt"
	"net/http"
	"regexp"
	"sort"
	"sync"
	"time"
)

const (
	// presenceTTL: a device that stopped saying it is in a note leaves it.
	presenceTTL = 40 * time.Second
	// maxPresenceState bounds one device's state (bytes of JSON).
	maxPresenceState = 1024
	// maxPresenceClients bounds the people shown in one note.
	maxPresenceClients = 24
)

var presenceClientID = regexp.MustCompile(`^[A-Za-z0-9_-]{8,64}$`)

// presenceEntry is one open editor of a note.
type presenceEntry struct {
	Client string         `json:"client"`
	UserID string         `json:"user_id"`
	Name   string         `json:"name"`
	State  map[string]any `json:"state,omitempty"`
	device string
	at     time.Time
}

// presenceRooms holds the open editors per note.
type presenceRooms struct {
	mu    sync.Mutex
	rooms map[string]map[string]*presenceEntry
}

// sweep drops the entries of a room that went quiet; the caller holds mu.
func (p *presenceRooms) sweep(note string, now time.Time) map[string]*presenceEntry {
	room := p.rooms[note]
	for k, e := range room {
		if now.Sub(e.at) > presenceTTL {
			delete(room, k)
		}
	}
	if len(room) == 0 {
		delete(p.rooms, note)
		return nil
	}
	return room
}

// put records e in note and returns the users to tell, or false when the room is full.
func (p *presenceRooms) put(note string, e presenceEntry, now time.Time) ([]presenceEntry, bool) {
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.rooms == nil {
		p.rooms = map[string]map[string]*presenceEntry{}
	}
	room := p.sweep(note, now)
	if room == nil {
		room = map[string]*presenceEntry{}
		p.rooms[note] = room
	}
	// Keyed by user and client, so a member cannot replace someone else's entry
	// by sending their client id (the ids are visible to everyone in the room).
	key := e.UserID + "/" + e.Client
	if _, in := room[key]; !in && len(room) >= maxPresenceClients {
		return nil, false
	}
	e.at = now
	room[key] = &e
	return p.others(room, key), true
}

// leave removes client from note and returns the others still in it.
func (p *presenceRooms) leave(note, client, userID string, now time.Time) []presenceEntry {
	p.mu.Lock()
	defer p.mu.Unlock()
	room := p.sweep(note, now)
	key := userID + "/" + client
	if _, ok := room[key]; !ok {
		return nil
	}
	delete(room, key)
	if len(room) == 0 {
		delete(p.rooms, note)
	}
	return p.others(room, key)
}

// snapshot is everyone in note, oldest arrival first.
func (p *presenceRooms) snapshot(note string, now time.Time) []presenceEntry {
	p.mu.Lock()
	defer p.mu.Unlock()
	return p.others(p.sweep(note, now), "")
}

func (p *presenceRooms) others(room map[string]*presenceEntry, except string) []presenceEntry {
	out := make([]presenceEntry, 0, len(room))
	for k, e := range room {
		if k != except {
			out = append(out, *e)
		}
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].Client != out[j].Client {
			return out[i].Client < out[j].Client
		}
		return out[i].UserID < out[j].UserID
	})
	return out
}

// tell wakes the streams of everyone else in the note (one signal per user).
func (s *Server) tellPresence(note, originDevice string, to []presenceEntry) {
	seen := map[string]bool{}
	for _, e := range to {
		if seen[e.UserID] {
			continue
		}
		seen[e.UserID] = true
		s.sync.Notifier().NotifyPresence(e.UserID, originDevice, note)
	}
}

// presenceEvent is the payload of the live stream's presence event.
func (s *Server) presenceEvent(note string) []byte {
	b, _ := json.Marshal(map[string]any{"note": note, "clients": s.presence.snapshot(note, s.now())})
	return b
}

func (s *Server) registerPresenceRoutes(mux *routes) {
	mux.handle("PUT /api/v1/notes/{id}/presence", signedIn, s.handlePutPresence)
	mux.handle("DELETE /api/v1/notes/{id}/presence", signedIn, s.handleLeavePresence)
}

func (s *Server) handlePutPresence(w http.ResponseWriter, r *http.Request) {
	u := userFrom(r.Context())
	if !s.presenceLimiter.allow(u.ID) {
		writeError(w, http.StatusTooManyRequests, "rate_limited", "too many presence updates, slow down")
		return
	}
	var in struct {
		Client string         `json:"client"`
		Device string         `json:"device"`
		State  map[string]any `json:"state"`
	}
	if err := readJSON(r, &in); err != nil {
		badBody(w, err)
		return
	}
	if !presenceClientID.MatchString(in.Client) {
		writeError(w, http.StatusBadRequest, "invalid_input", "client: 8 to 64 letters, digits, - or _")
		return
	}
	if b, _ := json.Marshal(in.State); len(b) > maxPresenceState {
		writeError(w, http.StatusBadRequest, "invalid_input", "state: at most 1 KB")
		return
	}
	if _, ok := s.liveEntity(w, r, "note", "note not found"); !ok {
		return
	}
	note := r.PathValue("id")
	others, ok := s.presence.put(note, presenceEntry{Client: in.Client, UserID: u.ID, Name: u.Name, State: in.State, device: in.Device}, s.now())
	if !ok {
		writeError(w, http.StatusConflict, "limit_reached", fmt.Sprintf("at most %d people can be in a note at once", maxPresenceClients))
		return
	}
	s.tellPresence(note, in.Device, others)
	writeJSON(w, http.StatusOK, map[string]any{"clients": others})
}

func (s *Server) handleLeavePresence(w http.ResponseWriter, r *http.Request) {
	u := userFrom(r.Context())
	note := r.PathValue("id")
	others := s.presence.leave(note, r.URL.Query().Get("client"), u.ID, s.now())
	s.tellPresence(note, r.URL.Query().Get("device"), others)
	writeJSON(w, http.StatusOK, map[string]any{"clients": others})
}
