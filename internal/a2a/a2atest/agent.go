// Package a2atest is an in-process A2A v1.0 agent for tests: it serves an Agent
// Card and the HTTP+JSON operations the client uses, records what it receives,
// and can misbehave on purpose (drop a connection, refuse cancellation).
package a2atest

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/a2a"
)

// Agent is a fake remote agent. Its fields are safe to read after the test drives it.
type Agent struct {
	Srv *httptest.Server
	// Token, when set, is the only bearer credential accepted.
	Token string

	mu       sync.Mutex
	sends    []a2a.Message
	tasks    map[string]*a2a.Task // by task id
	byMsg    map[string]string    // messageId -> task id
	canceled []string
	versions []string // A2A-Version header of every request
	seq      int

	// DropNextSend makes the next message:send read the request, record it and
	// close the connection without an answer: a timeout from the client's side.
	DropNextSend bool
	// RejectCancel makes every cancel answer 400.
	RejectCancel bool
}

// New starts an agent and closes it with the test.
func New(t testing.TB) *Agent {
	t.Helper()
	a := &Agent{tasks: map[string]*a2a.Task{}, byMsg: map[string]string{}}
	mux := http.NewServeMux()
	mux.HandleFunc("/.well-known/agent-card.json", a.card)
	mux.HandleFunc("/a2a/v1/", a.serve)
	a.Srv = httptest.NewServer(mux)
	t.Cleanup(a.Srv.Close)
	return a
}

// CardURL is where the Agent Card is served.
func (a *Agent) CardURL() string { return a.Srv.URL + "/.well-known/agent-card.json" }

// Endpoint is the HTTP+JSON base URL the card advertises.
func (a *Agent) Endpoint() string { return a.Srv.URL + "/a2a/v1" }

// Sends returns every message the agent has received, in order.
func (a *Agent) Sends() []a2a.Message {
	a.mu.Lock()
	defer a.mu.Unlock()
	return append([]a2a.Message(nil), a.sends...)
}

// Canceled returns the task ids that were canceled.
func (a *Agent) Canceled() []string {
	a.mu.Lock()
	defer a.mu.Unlock()
	return append([]string(nil), a.canceled...)
}

// Versions returns the A2A-Version header of every request received.
func (a *Agent) Versions() []string {
	a.mu.Lock()
	defer a.mu.Unlock()
	return append([]string(nil), a.versions...)
}

// SetState moves a task to a state, with optional text reply parts from the agent.
func (a *Agent) SetState(taskID, state string, reply ...string) {
	a.mu.Lock()
	defer a.mu.Unlock()
	t := a.tasks[taskID]
	if t == nil {
		return
	}
	t.Status = a2a.Status{State: state}
	if len(reply) > 0 {
		var parts []a2a.Part
		for _, r := range reply {
			parts = append(parts, a2a.Part{Text: r})
		}
		t.Status.Message = &a2a.Message{MessageID: "reply-" + taskID, Role: a2a.RoleAgent, Parts: parts}
	}
}

// TaskFor returns the task id the agent made for a messageId ("" when none).
func (a *Agent) TaskFor(messageID string) string {
	a.mu.Lock()
	defer a.mu.Unlock()
	return a.byMsg[messageID]
}

func (a *Agent) card(w http.ResponseWriter, r *http.Request) {
	card := a2a.Card{
		Name:        "Test agent",
		Description: "Fake A2A agent for tests",
		Version:     "1.0.0",
		SupportedInterfaces: []a2a.Interface{
			{URL: a.Endpoint(), ProtocolBinding: a2a.Binding, ProtocolVersion: a2a.Version},
		},
	}
	writeJSON(w, http.StatusOK, card)
}

func (a *Agent) serve(w http.ResponseWriter, r *http.Request) {
	a.mu.Lock()
	a.versions = append(a.versions, r.Header.Get(a2a.HeaderVersion))
	a.mu.Unlock()
	if a.Token != "" && r.Header.Get("Authorization") != "Bearer "+a.Token {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "unauthenticated"})
		return
	}
	path := strings.TrimPrefix(r.URL.Path, "/a2a/v1/")
	switch {
	case r.Method == http.MethodPost && path == "message:send":
		a.send(w, r)
	case r.Method == http.MethodGet && strings.HasPrefix(path, "tasks/"):
		a.get(w, strings.TrimPrefix(path, "tasks/"))
	case r.Method == http.MethodPost && strings.HasPrefix(path, "tasks/") && strings.HasSuffix(path, ":cancel"):
		a.cancel(w, strings.TrimSuffix(strings.TrimPrefix(path, "tasks/"), ":cancel"))
	default:
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "no such route"})
	}
}

func (a *Agent) send(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Message a2a.Message `json:"message"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.Message.MessageID == "" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid message"})
		return
	}
	a.mu.Lock()
	a.sends = append(a.sends, body.Message)
	drop := a.DropNextSend
	a.DropNextSend = false
	id, known := a.byMsg[body.Message.MessageID]
	if _, open := a.tasks[body.Message.TaskID]; !known && open && body.Message.TaskID != "" {
		// A reply to an open task: the agent goes back to work on it.
		a.tasks[body.Message.TaskID].Status.State = a2a.StateWorking
		id, known = body.Message.TaskID, true
	}
	if !known {
		a.seq++
		id = fmt.Sprintf("task-%d", a.seq)
		a.byMsg[body.Message.MessageID] = id
		a.tasks[id] = &a2a.Task{ID: id, ContextID: "ctx-" + id, Status: a2a.Status{State: a2a.StateSubmitted}}
	}
	task := *a.tasks[id]
	a.mu.Unlock()
	if drop {
		hj, ok := w.(http.Hijacker)
		if ok {
			if conn, _, err := hj.Hijack(); err == nil {
				conn.Close()
				return
			}
		}
	}
	writeJSON(w, http.StatusOK, a2a.SendResult{Task: &task})
}

func (a *Agent) get(w http.ResponseWriter, id string) {
	a.mu.Lock()
	t := a.tasks[id]
	var task a2a.Task
	if t != nil {
		task = *t
	}
	a.mu.Unlock()
	if t == nil {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "task not found"})
		return
	}
	writeJSON(w, http.StatusOK, task)
}

func (a *Agent) cancel(w http.ResponseWriter, id string) {
	a.mu.Lock()
	defer a.mu.Unlock()
	t := a.tasks[id]
	if t == nil {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "task not found"})
		return
	}
	if a.RejectCancel || a2aTerminal(t.Status.State) {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "task not cancelable"})
		return
	}
	t.Status = a2a.Status{State: a2a.StateCanceled}
	a.canceled = append(a.canceled, id)
	writeJSON(w, http.StatusOK, *t)
}

func a2aTerminal(s string) bool { return a2a.Terminal(s) }

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", a2a.MediaType)
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}
