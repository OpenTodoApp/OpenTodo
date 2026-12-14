// Package a2a is OpenTodo's outbound client for the Agent2Agent protocol, version
// 1.0 (OpenSpec change `a2a-dispatch`). It delegates a task to an agent account's
// remote agent and reads the agent's status back. It only ever calls out: no
// route accepts A2A requests, and no push configuration is created (design D3,
// D9). Every request goes through internal/outbound.
package a2a

import (
	"encoding/json"
	"errors"
	"strings"
)

// Version is the protocol version this client speaks. Binding names the
// preferred HTTP+JSON transport; JSONRPCBinding is also supported.
const (
	Version        = "1.0"
	Binding        = "HTTP+JSON"
	JSONRPCBinding = "JSONRPC"
	// MediaType is the request and response content type of the HTTP+JSON binding.
	MediaType = "application/a2a+json"
	// JSONRPCMediaType is the request and response content type of the JSON-RPC binding.
	JSONRPCMediaType = "application/json"
	// HeaderVersion carries the version on every request (spec 3.6.1).
	HeaderVersion = "A2A-Version"
)

// Task states of the v1.0 TaskState enumeration.
const (
	StateUnspecified   = "TASK_STATE_UNSPECIFIED"
	StateSubmitted     = "TASK_STATE_SUBMITTED"
	StateWorking       = "TASK_STATE_WORKING"
	StateCompleted     = "TASK_STATE_COMPLETED"
	StateFailed        = "TASK_STATE_FAILED"
	StateCanceled      = "TASK_STATE_CANCELED"
	StateInputRequired = "TASK_STATE_INPUT_REQUIRED"
	StateRejected      = "TASK_STATE_REJECTED"
	StateAuthRequired  = "TASK_STATE_AUTH_REQUIRED"
)

// Roles of a Message.
const (
	RoleUser  = "ROLE_USER"
	RoleAgent = "ROLE_AGENT"
)

// Terminal reports whether a state ends the task (spec 4.1.3). An agent that
// reports one never changes it again, so polling stops there.
func Terminal(state string) bool {
	switch state {
	case StateCompleted, StateFailed, StateCanceled, StateRejected:
		return true
	}
	return false
}

// Card is the subset of an Agent Card (spec 4.4.1) the client reads.
type Card struct {
	Name                string      `json:"name"`
	Description         string      `json:"description"`
	Version             string      `json:"version"`
	SupportedInterfaces []Interface `json:"supportedInterfaces"`
}

// Interface is one entry of supportedInterfaces (spec 4.4.6).
type Interface struct {
	URL             string `json:"url"`
	ProtocolBinding string `json:"protocolBinding"`
	ProtocolVersion string `json:"protocolVersion"`
}

// SelectedInterface returns the best supported A2A 1.0 interface. HTTP+JSON
// remains preferred when a card offers both; JSON-RPC is the compatible fallback.
func (c Card) SelectedInterface() (Interface, bool) {
	for _, binding := range []string{Binding, JSONRPCBinding} {
		for _, i := range c.SupportedInterfaces {
			if i.ProtocolBinding == binding && i.ProtocolVersion == Version && strings.TrimSpace(i.URL) != "" {
				i.URL = strings.TrimRight(strings.TrimSpace(i.URL), "/")
				return i, true
			}
		}
	}
	return Interface{}, false
}

// Endpoint returns the URL of the selected A2A 1.0 interface.
func (c Card) Endpoint() (string, bool) {
	i, ok := c.SelectedInterface()
	return i.URL, ok
}

// Part is a Part (spec 4.1.6). Only text is written by this client. Reads keep
// the other kinds so an agent's file is noticed and replaced by a note.
type Part struct {
	Text      string          `json:"text,omitempty"`
	Raw       string          `json:"raw,omitempty"`
	URL       string          `json:"url,omitempty"`
	Data      json.RawMessage `json:"data,omitempty"`
	Filename  string          `json:"filename,omitempty"`
	MediaType string          `json:"mediaType,omitempty"`
}

// IsFile reports whether a part carries a file or structured data rather than text.
func (p Part) IsFile() bool {
	return p.Raw != "" || p.URL != "" || len(p.Data) > 0
}

// Message is a Message (spec 4.1.4).
type Message struct {
	MessageID string `json:"messageId"`
	ContextID string `json:"contextId,omitempty"`
	TaskID    string `json:"taskId,omitempty"`
	Role      string `json:"role"`
	Parts     []Part `json:"parts"`
}

// Status is a TaskStatus (spec 4.1.2).
type Status struct {
	State   string   `json:"state"`
	Message *Message `json:"message,omitempty"`
	// Timestamp is an ISO 8601 string (spec 5.6.1); it is kept as sent.
	Timestamp string `json:"timestamp,omitempty"`
}

// Artifact is an Artifact (spec 4.1.7).
type Artifact struct {
	ArtifactID  string `json:"artifactId"`
	Name        string `json:"name,omitempty"`
	Description string `json:"description,omitempty"`
	Parts       []Part `json:"parts"`
}

// Task is a Task (spec 4.1.1).
type Task struct {
	ID        string     `json:"id"`
	ContextID string     `json:"contextId,omitempty"`
	Status    Status     `json:"status"`
	Artifacts []Artifact `json:"artifacts,omitempty"`
}

// SendResult is the response of SendMessage: a task, or a direct message reply.
type SendResult struct {
	Task    *Task    `json:"task,omitempty"`
	Message *Message `json:"message,omitempty"`
}

// sendRequest is the SendMessageRequest body (spec 3.2.1) without configuration.
type sendRequest struct {
	Message Message `json:"message"`
}

// ErrNoEndpoint: an Agent Card offers no supported A2A 1.0 interface.
var ErrNoEndpoint = errors.New("agent card has no HTTP+JSON or JSON-RPC interface for A2A 1.0")

// ErrBadCard: the Agent Card is not valid JSON or lacks a name.
var ErrBadCard = errors.New("agent card is not valid")
