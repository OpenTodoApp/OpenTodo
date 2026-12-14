// Package a2atest is an in-process A2A v1.0 agent for tests: it serves an Agent
// Card and the HTTP+JSON and JSON-RPC operations the client uses, records what it receives,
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
	// JSONRPCOnly advertises only the JSON-RPC binding. IncludeJSONRPC advertises
	// it before HTTP+JSON to verify the client selects its preferred supported binding.
	JSONRPCOnly    bool
	IncludeJSONRPC bool

	mu         sync.Mutex
	sends      []a2a.Message
	tasks      map[string]*a2a.Task // by task id
	byMsg      map[string]string    // messageId -> task id
	canceled   []string
	versions   []string // A2A-Version header of every request
	rpcMethods []string
	requests   []Request
	seq        int

	// DropNextSend makes the next message:send read the request, record it and
	// close the connection without an answer: a timeout from the client's side.
	DropNextSend bool
	// RejectCancel makes every cancel answer 400.
	RejectCancel bool
}

// Request is the relevant header and method data captured from one request.
type Request struct {
	Version       string
	ContentType   string
	Accept        string
	Authorization string
}

// New starts an agent and closes it with the test.
func New(t testing.TB) *Agent {
	t.Helper()
	a := &Agent{tasks: map[string]*a2a.Task{}, byMsg: map[string]string{}}
	mux := http.NewServeMux()
	mux.HandleFunc("/.well-known/agent-card.json", a.card)
	mux.HandleFunc("/a2a/v1/jsonrpc", a.serveJSONRPC)
	mux.HandleFunc("/a2a/v1/", a.serve)
	a.Srv = httptest.NewServer(mux)
	t.Cleanup(a.Srv.Close)
	return a
}

// CardURL is where the Agent Card is served.
func (a *Agent) CardURL() string { return a.Srv.URL + "/.well-known/agent-card.json" }

// Endpoint is the HTTP+JSON base URL the card advertises.
func (a *Agent) Endpoint() string { return a.Srv.URL + "/a2a/v1" }

// JSONRPCEndpoint is the JSON-RPC URL the card advertises.
func (a *Agent) JSONRPCEndpoint() string { return a.Srv.URL + "/a2a/v1/jsonrpc" }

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

// RPCMethods returns the JSON-RPC methods received, in order.
func (a *Agent) RPCMethods() []string {
	a.mu.Lock()
	defer a.mu.Unlock()
	return append([]string(nil), a.rpcMethods...)
}

// Requests returns the headers captured from all HTTP requests, in order.
func (a *Agent) Requests() []Request {
	a.mu.Lock()
	defer a.mu.Unlock()
	return append([]Request(nil), a.requests...)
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
	interfaces := make([]a2a.Interface, 0, 2)
	if a.JSONRPCOnly || a.IncludeJSONRPC {
		interfaces = append(interfaces, a2a.Interface{URL: a.JSONRPCEndpoint(), ProtocolBinding: a2a.JSONRPCBinding, ProtocolVersion: a2a.Version})
	}
	if !a.JSONRPCOnly {
		interfaces = append(interfaces, a2a.Interface{URL: a.Endpoint(), ProtocolBinding: a2a.Binding, ProtocolVersion: a2a.Version})
	}
	card := a2a.Card{
		Name:                "Test agent",
		Description:         "Fake A2A agent for tests",
		Version:             "1.0.0",
		SupportedInterfaces: interfaces,
	}
	writeJSON(w, http.StatusOK, card)
}

func (a *Agent) serve(w http.ResponseWriter, r *http.Request) {
	a.mu.Lock()
	a.versions = append(a.versions, r.Header.Get(a2a.HeaderVersion))
	a.requests = append(a.requests, requestHeaders(r))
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

type jsonRPCRequest struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      json.RawMessage `json:"id"`
	Method  string          `json:"method"`
	Params  json.RawMessage `json:"params"`
}

type jsonRPCResponse struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      json.RawMessage `json:"id"`
	Result  any             `json:"result,omitempty"`
	Error   *jsonRPCError   `json:"error,omitempty"`
}

type jsonRPCError struct {
	Code    int    `json:"code"`
	Message string `json:"message"`
}

func requestHeaders(r *http.Request) Request {
	return Request{Version: r.Header.Get(a2a.HeaderVersion), ContentType: r.Header.Get("Content-Type"),
		Accept: r.Header.Get("Accept"), Authorization: r.Header.Get("Authorization")}
}

func (a *Agent) serveJSONRPC(w http.ResponseWriter, r *http.Request) {
	a.mu.Lock()
	a.versions = append(a.versions, r.Header.Get(a2a.HeaderVersion))
	a.requests = append(a.requests, requestHeaders(r))
	a.mu.Unlock()
	if r.Method != http.MethodPost {
		writeRPCError(w, nil, -32600, "invalid request")
		return
	}
	var request jsonRPCRequest
	if err := json.NewDecoder(r.Body).Decode(&request); err != nil || request.JSONRPC != "2.0" || len(request.ID) == 0 || request.Method == "" {
		writeRPCError(w, request.ID, -32600, "invalid request")
		return
	}
	a.mu.Lock()
	a.rpcMethods = append(a.rpcMethods, request.Method)
	a.mu.Unlock()
	if a.Token != "" && r.Header.Get("Authorization") != "Bearer "+a.Token {
		writeRPCError(w, request.ID, -32000, "unauthenticated")
		return
	}
	switch request.Method {
	case "SendMessage":
		var params struct {
			Message a2a.Message `json:"message"`
		}
		if err := json.Unmarshal(request.Params, &params); err != nil || params.Message.MessageID == "" {
			writeRPCError(w, request.ID, -32602, "invalid params")
			return
		}
		task, drop := a.storeMessage(params.Message)
		if drop {
			if hj, ok := w.(http.Hijacker); ok {
				if conn, _, err := hj.Hijack(); err == nil {
					conn.Close()
					return
				}
			}
		}
		writeRPC(w, jsonRPCResponse{JSONRPC: "2.0", ID: request.ID, Result: a2a.SendResult{Task: &task}})
	case "GetTask":
		var params struct {
			ID string `json:"id"`
		}
		if err := json.Unmarshal(request.Params, &params); err != nil || params.ID == "" {
			writeRPCError(w, request.ID, -32602, "invalid params")
			return
		}
		task, ok := a.getTask(params.ID)
		if !ok {
			writeRPCError(w, request.ID, -32001, "task not found")
			return
		}
		writeRPC(w, jsonRPCResponse{JSONRPC: "2.0", ID: request.ID, Result: task})
	case "CancelTask":
		var params struct {
			ID string `json:"id"`
		}
		if err := json.Unmarshal(request.Params, &params); err != nil || params.ID == "" {
			writeRPCError(w, request.ID, -32602, "invalid params")
			return
		}
		task, code := a.cancelTask(params.ID)
		if code == -32001 || code == -32002 {
			message := "task not found"
			if code == -32002 {
				message = "task not cancelable"
			}
			writeRPCError(w, request.ID, code, message)
			return
		}
		writeRPC(w, jsonRPCResponse{JSONRPC: "2.0", ID: request.ID, Result: task})
	default:
		writeRPCError(w, request.ID, -32601, "method not found")
	}
}

func writeRPC(w http.ResponseWriter, v jsonRPCResponse) {
	w.Header().Set("Content-Type", a2a.JSONRPCMediaType)
	_ = json.NewEncoder(w).Encode(v)
}

func writeRPCError(w http.ResponseWriter, id json.RawMessage, code int, message string) {
	writeRPC(w, jsonRPCResponse{JSONRPC: "2.0", ID: id, Error: &jsonRPCError{Code: code, Message: message}})
}

func (a *Agent) send(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Message a2a.Message `json:"message"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.Message.MessageID == "" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid message"})
		return
	}
	task, drop := a.storeMessage(body.Message)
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

func (a *Agent) storeMessage(message a2a.Message) (a2a.Task, bool) {
	a.mu.Lock()
	defer a.mu.Unlock()
	a.sends = append(a.sends, message)
	drop := a.DropNextSend
	a.DropNextSend = false
	id, known := a.byMsg[message.MessageID]
	if _, open := a.tasks[message.TaskID]; !known && open && message.TaskID != "" {
		// A reply to an open task: the agent goes back to work on it.
		a.tasks[message.TaskID].Status.State = a2a.StateWorking
		id, known = message.TaskID, true
	}
	if !known {
		a.seq++
		id = fmt.Sprintf("task-%d", a.seq)
		a.byMsg[message.MessageID] = id
		a.tasks[id] = &a2a.Task{ID: id, ContextID: "ctx-" + id, Status: a2a.Status{State: a2a.StateSubmitted}}
	}
	return *a.tasks[id], drop
}

func (a *Agent) get(w http.ResponseWriter, id string) {
	task, ok := a.getTask(id)
	if !ok {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "task not found"})
		return
	}
	writeJSON(w, http.StatusOK, task)
}

func (a *Agent) getTask(id string) (a2a.Task, bool) {
	a.mu.Lock()
	defer a.mu.Unlock()
	t := a.tasks[id]
	if t == nil {
		return a2a.Task{}, false
	}
	return *t, true
}

func (a *Agent) cancel(w http.ResponseWriter, id string) {
	task, code := a.cancelTask(id)
	if code == -32001 {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "task not found"})
		return
	}
	if code == -32002 {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "task not cancelable"})
		return
	}
	writeJSON(w, http.StatusOK, task)
}

func (a *Agent) cancelTask(id string) (a2a.Task, int) {
	a.mu.Lock()
	defer a.mu.Unlock()
	t := a.tasks[id]
	if t == nil {
		return a2a.Task{}, -32001
	}
	if a.RejectCancel || a2aTerminal(t.Status.State) {
		return a2a.Task{}, -32002
	}
	t.Status = a2a.Status{State: a2a.StateCanceled}
	a.canceled = append(a.canceled, id)
	return *t, 0
}

func a2aTerminal(s string) bool { return a2a.Terminal(s) }

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", a2a.MediaType)
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}
