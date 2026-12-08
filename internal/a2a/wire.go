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

// Version is the protocol version this client speaks; Binding the only binding.
const (
	Version = "1.0"
	Binding = "HTTP+JSON"
	// MediaType is the request and response content type of the HTTP+JSON binding.
	MediaType = "application/a2a+json"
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

// Endpoint is the base URL of the first interface that speaks HTTP+JSON at
// version 1.0 ("" and false when there is none). The first entry is preferred
// (spec 4.4.1).
func (c Card) Endpoint() (string, bool) {
	for _, i := range c.SupportedInterfaces {
		if i.ProtocolBinding == Binding && i.ProtocolVersion == Version && i.URL != "" {
			return strings.TrimRight(i.URL, "/"), true
		}
	}
	return "", false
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

// ErrNoEndpoint: an Agent Card offers no HTTP+JSON interface at version 1.0.
var ErrNoEndpoint = errors.New("agent card has no HTTP+JSON interface for A2A 1.0")

// ErrBadCard: the Agent Card is not valid JSON or lacks a name.
var ErrBadCard = errors.New("agent card is not valid")
