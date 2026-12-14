package a2a

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/outbound"
)

// Timeout bounds one request; MaxCardBytes and MaxResponseBytes bound what an
// agent may send back. A larger body is an error, never a truncated read.
const (
	Timeout          = 20 * time.Second
	MaxCardBytes     = 256 << 10
	MaxResponseBytes = 1 << 20
)

// Errors the delegation worker tells apart.
var (
	// ErrTaskNotFound: the agent does not know the task (404).
	ErrTaskNotFound = errors.New("a2a task not found")
	// ErrNotCancelable: the agent refuses to cancel (400: not cancelable or
	// cancellation unsupported).
	ErrNotCancelable = errors.New("a2a task not cancelable")
	// ErrTooLarge: a response exceeded its size limit.
	ErrTooLarge = errors.New("a2a response too large")
)

// HTTPError is an agent's non-success answer that no sentinel covers.
type HTTPError struct {
	Op     string
	Status int
}

func (e *HTTPError) Error() string { return fmt.Sprintf("a2a %s: HTTP %d", e.Op, e.Status) }

// Client calls A2A agents over HTTP+JSON or JSON-RPC. Its HTTP client comes from
// outbound.NewClient, so it dials only addresses the owner's policy allows and
// never follows a redirect.
type Client struct {
	HTTP    *http.Client
	Binding string
}

// NewClient returns a client whose dialer uses allowPrivate to decide whether
// private network addresses may be dialled (nil: never).
func NewClient(allowPrivate func(ctx context.Context) bool) *Client {
	d := &outbound.Dialer{AllowPrivate: allowPrivate}
	return &Client{HTTP: outbound.NewClient(d, Timeout), Binding: Binding}
}

// WithBinding returns a client copy that uses one advertised interface. It
// shares the outbound HTTP policy and does not mutate a client used by workers
// for other connections.
func (c *Client) WithBinding(binding string) *Client {
	if binding == "" {
		binding = Binding
	}
	copy := *c
	copy.Binding = binding
	return &copy
}

// FetchCard reads the Agent Card at cardURL and checks it offers an interface
// the client can use.
func (c *Client) FetchCard(ctx context.Context, cardURL string) (Card, error) {
	var card Card
	body, err := c.do(ctx, "card", http.MethodGet, cardURL, "", nil, MaxCardBytes)
	if err != nil {
		return card, err
	}
	if err := json.Unmarshal(body, &card); err != nil || card.Name == "" {
		return card, ErrBadCard
	}
	if _, ok := card.SelectedInterface(); !ok {
		return card, ErrNoEndpoint
	}
	return card, nil
}

// SendMessage delegates work: one message to endpoint. token is the connection's
// bearer credential ("" for none). The message's messageId is the delegation id,
// so a retry that sends the same id is recognisable to the agent (spec 3.3.1).
func (c *Client) SendMessage(ctx context.Context, endpoint, token string, msg Message) (SendResult, error) {
	var out SendResult
	if c.Binding == JSONRPCBinding {
		return out, c.jsonRPC(ctx, "send", endpoint, token, "SendMessage", sendRequest{Message: msg}, &out)
	}
	payload, err := json.Marshal(sendRequest{Message: msg})
	if err != nil {
		return out, err
	}
	body, err := c.do(ctx, "send", http.MethodPost, endpoint+"/message:send", token, payload, MaxResponseBytes)
	if err != nil {
		return out, err
	}
	if err := json.Unmarshal(body, &out); err != nil {
		return out, fmt.Errorf("a2a send: response is not valid JSON: %w", err)
	}
	return out, nil
}

// GetTask reads a task's current status and artifacts.
func (c *Client) GetTask(ctx context.Context, endpoint, token, taskID string) (Task, error) {
	var out Task
	if c.Binding == JSONRPCBinding {
		return out, c.jsonRPC(ctx, "get", endpoint, token, "GetTask", struct {
			ID string `json:"id"`
		}{ID: taskID}, &out)
	}
	body, err := c.do(ctx, "get", http.MethodGet, endpoint+"/tasks/"+url.PathEscape(taskID), token, nil, MaxResponseBytes)
	if err != nil {
		return out, err
	}
	if err := json.Unmarshal(body, &out); err != nil {
		return out, fmt.Errorf("a2a get: response is not valid JSON: %w", err)
	}
	return out, nil
}

// CancelTask asks the agent to stop a task (spec 3.1.5). It is idempotent on the
// agent's side, so a retry is harmless.
func (c *Client) CancelTask(ctx context.Context, endpoint, token, taskID string) (Task, error) {
	var out Task
	if c.Binding == JSONRPCBinding {
		return out, c.jsonRPC(ctx, "cancel", endpoint, token, "CancelTask", struct {
			ID string `json:"id"`
		}{ID: taskID}, &out)
	}
	body, err := c.do(ctx, "cancel", http.MethodPost, endpoint+"/tasks/"+url.PathEscape(taskID)+":cancel", token, []byte("{}"), MaxResponseBytes)
	if err != nil {
		return out, err
	}
	if err := json.Unmarshal(body, &out); err != nil {
		return out, fmt.Errorf("a2a cancel: response is not valid JSON: %w", err)
	}
	return out, nil
}

// do performs one request and returns the body, mapping the status codes the
// caller distinguishes. The version header goes on every request (spec 3.6.1).
func (c *Client) do(ctx context.Context, op, method, target, token string, payload []byte, limit int64) ([]byte, error) {
	return c.doWithMediaType(ctx, op, method, target, token, payload, limit, MediaType)
}

type jsonRPCRequest struct {
	JSONRPC string `json:"jsonrpc"`
	ID      int    `json:"id"`
	Method  string `json:"method"`
	Params  any    `json:"params"`
}

type jsonRPCResponse struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      json.RawMessage `json:"id"`
	Result  json.RawMessage `json:"result"`
	Error   *struct {
		Code    int    `json:"code"`
		Message string `json:"message"`
	} `json:"error"`
}

// RPCError keeps the remote message out of the stored connection error: an
// agent can echo task text or other sensitive data in its error response.
type RPCError struct {
	Op   string
	Code int
}

func (e *RPCError) Error() string { return fmt.Sprintf("a2a %s: JSON-RPC error %d", e.Op, e.Code) }

func (c *Client) jsonRPC(ctx context.Context, op, endpoint, token, method string, params, out any) error {
	const requestID = 1
	payload, err := json.Marshal(jsonRPCRequest{JSONRPC: "2.0", ID: requestID, Method: method, Params: params})
	if err != nil {
		return err
	}
	body, err := c.doWithMediaType(ctx, op, http.MethodPost, endpoint, token, payload, MaxResponseBytes, JSONRPCMediaType)
	if err != nil {
		return err
	}
	var response jsonRPCResponse
	if err := json.Unmarshal(body, &response); err != nil {
		return fmt.Errorf("a2a %s: JSON-RPC response is not valid JSON: %w", op, err)
	}
	if response.JSONRPC != "2.0" || !bytes.Equal(bytes.TrimSpace(response.ID), []byte("1")) {
		return fmt.Errorf("a2a %s: invalid JSON-RPC response envelope", op)
	}
	if response.Error != nil {
		switch response.Error.Code {
		case -32001:
			return ErrTaskNotFound
		case -32002:
			if op == "cancel" {
				return ErrNotCancelable
			}
		}
		return &RPCError{Op: op, Code: response.Error.Code}
	}
	if len(response.Result) == 0 {
		return fmt.Errorf("a2a %s: JSON-RPC response has neither result nor error", op)
	}
	if err := json.Unmarshal(response.Result, out); err != nil {
		return fmt.Errorf("a2a %s: JSON-RPC result is invalid: %w", op, err)
	}
	return nil
}

func (c *Client) doWithMediaType(ctx context.Context, op, method, target, token string, payload []byte, limit int64, mediaType string) ([]byte, error) {
	if _, err := outbound.ValidateURL(target); err != nil {
		return nil, err
	}
	var reader io.Reader
	if payload != nil {
		reader = bytes.NewReader(payload)
	}
	req, err := http.NewRequestWithContext(ctx, method, target, reader)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Accept", mediaType)
	req.Header.Set(HeaderVersion, Version)
	if payload != nil {
		req.Header.Set("Content-Type", mediaType)
	}
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	resp, err := c.HTTP.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	body, err := io.ReadAll(io.LimitReader(resp.Body, limit+1))
	if err != nil {
		return nil, err
	}
	if int64(len(body)) > limit {
		return nil, ErrTooLarge
	}
	switch {
	case resp.StatusCode >= 200 && resp.StatusCode < 300:
		return body, nil
	case resp.StatusCode == http.StatusNotFound && op != "card":
		return nil, ErrTaskNotFound
	case resp.StatusCode == http.StatusBadRequest && op == "cancel":
		return nil, ErrNotCancelable
	}
	return nil, &HTTPError{Op: op, Status: resp.StatusCode}
}
