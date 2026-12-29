package assistant

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/textutil"
)

// ChatProvider is the Chat Completions wire format on the standard library
// (design D3), used for OpenAI, Gemini (Google's OpenAI-compatible endpoint)
// and any compatible endpoint (Ollama, LM Studio, OpenRouter and others):
// `/chat/completions` with stream, stream_options.include_usage, tools and
// tool_choice auto. Never used for Anthropic.
type ChatProvider struct {
	// Name is openai, gemini or compatible (request details differ slightly).
	Name    string
	BaseURL string
	Key     string
	Model   string
	HTTP    *http.Client
	// Retries for 429 and 5xx answers before the stream starts.
	Retries int
	Backoff time.Duration
}

// Start implements Provider.
func (p *ChatProvider) Start(req Request) Conversation {
	msgs := []map[string]any{{"role": "system", "content": req.System}}
	for _, m := range req.Messages {
		if m.Text == "" {
			continue
		}
		role := "user"
		if m.Role == "assistant" {
			role = "assistant"
		}
		if role == "user" && len(m.Images) > 0 {
			// Image parts with data: URLs (voice-ramble D5).
			parts := []map[string]any{{"type": "text", "text": m.Text}}
			for _, img := range m.Images {
				parts = append(parts, map[string]any{"type": "image_url", "image_url": map[string]any{"url": "data:" + img.MediaType + ";base64," + img.Data}})
			}
			msgs = append(msgs, map[string]any{"role": role, "content": parts})
			continue
		}
		msgs = append(msgs, map[string]any{"role": role, "content": m.Text})
	}
	return &chatConv{p: p, messages: msgs, tools: p.tools(req.Tools), maxTokens: req.MaxTokens, images: hasImages(req.Messages), completionTokens: p.Name == OpenAI}
}

// tools are the function declarations of a request.
func (p *ChatProvider) tools(defs []ToolDef) []map[string]any {
	var tools []map[string]any
	for _, t := range defs {
		schema := t.Schema
		if p.Name == Gemini {
			// Gemini's function declarations take an OpenAPI subset without type lists.
			schema = strictSchema(t.Schema, true)
		}
		tools = append(tools, map[string]any{"type": "function", "function": map[string]any{
			"name": t.Name, "description": t.Description, "parameters": schema,
		}})
	}
	return tools
}

// SetTools implements Conversation (assistant-lean-tools D1).
func (c *chatConv) SetTools(tools []ToolDef) { c.tools = c.p.tools(tools) }

type chatConv struct {
	p         *ChatProvider
	messages  []map[string]any
	tools     []map[string]any
	maxTokens int64
	// images marks a turn that carries photos (a 400 about them is images_unsupported).
	images bool
	// effortNone sends reasoning_effort "none", set once the provider refused
	// tools at the model's default reasoning effort (askAgain).
	effortNone bool
	// completionTokens sends the limit as max_completion_tokens: always on
	// OpenAI, and elsewhere once the provider refused max_tokens (Azure
	// OpenAI's reasoning models, issue #2087).
	completionTokens bool
	// noUsage leaves stream_options out once the provider refused it (#3768):
	// the answer then carries no token counts.
	noUsage bool
}

func (c *chatConv) body() ([]byte, error) {
	b := map[string]any{
		"model":    c.p.Model,
		"messages": c.messages,
		"stream":   true,
	}
	if !c.noUsage {
		b["stream_options"] = map[string]any{"include_usage": true}
	}
	if len(c.tools) > 0 {
		b["tools"] = c.tools
		b["tool_choice"] = "auto"
	}
	if c.effortNone {
		b["reasoning_effort"] = "none"
	}
	if c.maxTokens > 0 {
		if c.completionTokens {
			b["max_completion_tokens"] = c.maxTokens
		} else {
			b["max_tokens"] = c.maxTokens
		}
	}
	return json.Marshal(b)
}

// chatUsage is the usage of a Chat Completions stream's final chunk.
type chatUsage struct {
	PromptTokens        int64 `json:"prompt_tokens"`
	CompletionTokens    int64 `json:"completion_tokens"`
	PromptTokensDetails *struct {
		CachedTokens int64 `json:"cached_tokens"`
	} `json:"prompt_tokens_details"`
}

// tokens splits prompt_tokens, which includes the cached part (OpenAI, and
// Gemini through its OpenAI-compatible endpoint), into fresh and cached input.
func (u *chatUsage) tokens() Tokens {
	t := Tokens{Input: u.PromptTokens, Output: u.CompletionTokens}
	if d := u.PromptTokensDetails; d != nil && d.CachedTokens > 0 {
		t.CachedRead = min(d.CachedTokens, t.Input)
		t.Input -= t.CachedRead
	}
	return t
}

// contentText reads a stream chunk's delta.content: a plain string on most
// servers, an array of typed parts on reasoning models (Mistral Large sends
// [{"type":"thinking",...},{"type":"text","text":...}]). Only text parts count;
// thinking and other part types are skipped. An unrecognised shape yields nil.
func contentText(raw json.RawMessage) []string {
	if len(raw) == 0 || string(raw) == "null" {
		return nil
	}
	var s string
	if err := json.Unmarshal(raw, &s); err == nil {
		return []string{s}
	}
	var parts []struct {
		Type string `json:"type"`
		Text string `json:"text"`
	}
	if err := json.Unmarshal(raw, &parts); err == nil {
		var out []string
		for _, p := range parts {
			if p.Type == "text" {
				out = append(out, p.Text)
			}
		}
		return out
	}
	return nil
}

// maxStreamLine bounds one SSE line (a tool call's arguments arrive in pieces).
const maxStreamLine = 1 << 20

func (c *chatConv) Next(ctx context.Context, onText func(string)) (Round, error) {
	body, err := c.body()
	if err != nil {
		return Round{}, err
	}
	resp, err := c.post(ctx, body)
	if err != nil {
		return Round{}, err
	}
	defer resp.Body.Close()

	type callAcc struct {
		id, name string
		args     strings.Builder
		// extra is the call's extra_content, echoed back unchanged: Gemini 3
		// and later put the thought signature there and refuse the next
		// round with 400 INVALID_ARGUMENT without it (issue #2921).
		extra json.RawMessage
	}
	var calls []*callAcc
	var text strings.Builder
	var r Round
	finish := ""
	sc := bufio.NewScanner(resp.Body)
	sc.Buffer(make([]byte, 64*1024), maxStreamLine)
	for sc.Scan() {
		line := sc.Text()
		data, ok := strings.CutPrefix(line, "data:")
		if !ok {
			continue
		}
		data = strings.TrimSpace(data)
		if data == "[DONE]" {
			break
		}
		var chunk struct {
			Choices []struct {
				Delta struct {
					// Content is a string on most servers, but reasoning
					// models (Mistral Large, ...) send an array of typed
					// content parts; read it as raw JSON and split below.
					Content   json.RawMessage `json:"content"`
					ToolCalls []struct {
						Index        *int            `json:"index"`
						ID           string          `json:"id"`
						ExtraContent json.RawMessage `json:"extra_content"`
						Function     struct {
							Name      string `json:"name"`
							Arguments string `json:"arguments"`
						} `json:"function"`
					} `json:"tool_calls"`
				} `json:"delta"`
				FinishReason *string `json:"finish_reason"`
			} `json:"choices"`
			Usage *chatUsage `json:"usage"`
			Error *struct {
				Type string `json:"type"`
			} `json:"error"`
		}
		if json.Unmarshal([]byte(data), &chunk) != nil {
			return Round{}, &ProviderError{Code: CodeProviderError, Msg: "the provider sent a stream this server could not read"}
		}
		if chunk.Error != nil {
			return Round{}, &ProviderError{Code: CodeProviderError, Type: chunk.Error.Type, Msg: "the provider reported an error while answering"}
		}
		if chunk.Usage != nil {
			r.Tokens = chunk.Usage.tokens()
		}
		for _, ch := range chunk.Choices {
			for _, s := range contentText(ch.Delta.Content) {
				if s != "" {
					text.WriteString(s)
					onText(s)
				}
			}
			for _, tc := range ch.Delta.ToolCalls {
				i := len(calls)
				if tc.Index != nil {
					i = *tc.Index
				} else if tc.ID == "" && len(calls) > 0 {
					i = len(calls) - 1
				}
				if i < 0 || i > 128 {
					return Round{}, &ProviderError{Code: CodeProviderError, Msg: "the provider sent too many tool calls"}
				}
				for len(calls) <= i {
					calls = append(calls, &callAcc{})
				}
				if tc.ID != "" {
					calls[i].id = tc.ID
				}
				if tc.Function.Name != "" {
					calls[i].name = tc.Function.Name
				}
				calls[i].args.WriteString(tc.Function.Arguments)
				if len(tc.ExtraContent) > 0 && string(tc.ExtraContent) != "null" {
					calls[i].extra = tc.ExtraContent
				}
			}
			if ch.FinishReason != nil && *ch.FinishReason != "" {
				finish = *ch.FinishReason
			}
		}
	}
	if err := sc.Err(); err != nil {
		if ctx.Err() != nil {
			return Round{}, ctx.Err()
		}
		return Round{}, &ProviderError{Code: CodeProviderError, Msg: "the provider's answer was cut off"}
	}
	r.RawStop = finish
	r.Stop = chatStop(finish, len(calls) > 0)
	if r.Stop == StopToolUse {
		var tcs []map[string]any
		for i, cl := range calls {
			if cl.id == "" {
				cl.id = fmt.Sprintf("call_%d", i)
			}
			args := cl.args.String()
			if strings.TrimSpace(args) == "" {
				args = "{}"
			}
			r.ToolCalls = append(r.ToolCalls, ToolCall{ID: cl.id, Name: cl.name, Args: json.RawMessage(args)})
			tc := map[string]any{"id": cl.id, "type": "function", "function": map[string]any{"name": cl.name, "arguments": args}}
			if cl.extra != nil {
				tc["extra_content"] = cl.extra
			}
			tcs = append(tcs, tc)
		}
		msg := map[string]any{"role": "assistant", "tool_calls": tcs}
		if text.Len() > 0 {
			msg["content"] = text.String()
		} else {
			msg["content"] = nil
		}
		c.messages = append(c.messages, msg)
	}
	return r, nil
}

// chatStop reads a chat completion's finish reason.
func chatStop(finish string, hasCalls bool) Stop {
	var stop Stop
	switch finish {
	case "stop":
		stop = StopEndTurn
	case "tool_calls", "function_call":
		stop = StopToolUse
	case "length":
		stop = StopMaxTokens
	case "content_filter":
		stop = StopRefusal
	case "":
		// Some compatible servers end the stream without a finish reason.
		stop = StopEndTurn
	default:
		stop = Stop(finish)
	}
	if stop == StopEndTurn && hasCalls {
		return StopToolUse // some servers report "stop" with tool calls
	}
	return stop
}

func (c *chatConv) AddToolResults(results []ToolResult) {
	for _, r := range results {
		content := r.Content
		if r.IsError {
			// The wire format has no error flag: say it in the content.
			content = "ERROR: " + content
		}
		c.messages = append(c.messages, map[string]any{"role": "tool", "tool_call_id": r.ID, "content": content})
	}
}

// post sends the request, retrying 429 and 5xx answers with backoff before
// any of the stream has been read. Errors carry status and type only.
func (c *chatConv) post(ctx context.Context, body []byte) (*http.Response, error) {
	url := strings.TrimRight(c.p.BaseURL, "/") + "/chat/completions"
	backoff := c.p.Backoff
	if backoff == 0 {
		backoff = 500 * time.Millisecond
	}
	// attempt counts 429 and 5xx retries only: asking again after a refused
	// parameter (askAgain) does not use one up.
	for attempt := 0; ; {
		req, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewReader(body))
		if err != nil {
			return nil, &ProviderError{Code: CodeProviderError, Msg: "the provider URL is not valid"}
		}
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Accept", "text/event-stream")
		if c.p.Key != "" {
			req.Header.Set("Authorization", "Bearer "+c.p.Key)
		}
		resp, err := c.p.HTTP.Do(req)
		if err != nil {
			if ctx.Err() != nil {
				return nil, ctx.Err()
			}
			if errors.Is(err, ErrPrivateTarget) {
				return nil, &ProviderError{Code: CodeProviderError, Type: "private_target", Msg: "the endpoint resolves to a private network address and the server owner has not allowed private endpoints"}
			}
			return nil, &ProviderError{Code: CodeProviderError, Msg: "the provider could not be reached"}
		}
		if resp.StatusCode == http.StatusOK {
			return resp, nil
		}
		errBody, _ := io.ReadAll(io.LimitReader(resp.Body, maxErrorBody))
		resp.Body.Close()
		retry := resp.StatusCode == 429 || resp.StatusCode >= 500
		if resp.StatusCode >= 300 && resp.StatusCode < 400 {
			return nil, &ProviderError{Code: CodeProviderError, Status: resp.StatusCode, Msg: "the endpoint answered with a redirect, which this server does not follow"}
		}
		if c.images && imageRefusal(resp.StatusCode, string(errBody)) {
			typ, _ := readChatError(errBody)
			return nil, imagesUnsupported(resp.StatusCode, typ)
		}
		if c.askAgain(refusedParam(resp.StatusCode, errBody)) {
			if body, err = c.body(); err != nil {
				return nil, err
			}
			continue
		}
		if !retry || attempt >= c.p.Retries {
			return nil, chatError(c.p.Name, resp.StatusCode, errBody)
		}
		select {
		case <-ctx.Done():
			return nil, ctx.Err()
		case <-time.After(backoff << attempt):
		}
		attempt++
	}
}

// askAgain adapts the request to a 400 that names r's parameter and reports
// whether to send it again; each adaptation happens at most once per
// conversation.
//   - reasoning_effort, on a request with tools: models such as GPT-6 Luna
//     call tools in Chat Completions only without reasoning (issue #2045), so
//     send reasoning_effort "none".
//   - max_tokens with code unsupported_parameter: reasoning models, such as
//     OpenAI's on Azure's v1 endpoint, take the limit only as
//     max_completion_tokens (issue #2087). Another code, such as
//     invalid_value for a limit that is too large, is not asked again.
//   - stream_options: gateways that refuse it (issue #3768) are asked again
//     without it, and the answer has no token counts.
func (c *chatConv) askAgain(r refusal) bool {
	switch {
	case r.param == "reasoning_effort" && !c.effortNone && len(c.tools) > 0:
		c.effortNone = true
	case r.param == "max_tokens" && r.code == "unsupported_parameter" && !c.completionTokens && c.maxTokens > 0:
		c.completionTokens = true
	case strings.HasPrefix(r.param, "stream_options") && !c.noUsage:
		c.noUsage = true
	default:
		return false
	}
	return true
}

// refusal is the parameter and code a 400 names.
type refusal struct{ param, code string }

// refusedParam reads the param and code of a 400's error, or of the body's
// top level when the error has no param (OpenAI's and Azure OpenAI's form).
// Fields of another type, or an error that is not an object, read as empty.
func refusedParam(status int, b []byte) refusal {
	if status != http.StatusBadRequest {
		return refusal{}
	}
	type fields struct {
		Param any `json:"param"`
		Code  any `json:"code"`
	}
	var top struct {
		fields
		Error json.RawMessage `json:"error"`
	}
	if json.Unmarshal(b, &top) != nil {
		return refusal{}
	}
	str := func(v any) string { s, _ := v.(string); return s }
	var inner fields
	if json.Unmarshal(top.Error, &inner) == nil && str(inner.Param) != "" {
		return refusal{str(inner.Param), str(inner.Code)}
	}
	return refusal{str(top.Param), str(top.Code)}
}

// maxErrorBody bounds the part of an error answer that is read.
const maxErrorBody = 4096

// readChatError reads an error body as {"error":{…}} or as an array whose
// first element is one (Google's form). typ is the error's type, else its
// string code, else its status, clipped. badKey reports an error that marks an
// invalid API key: a details reason API_KEY_INVALID, OpenAI's code
// invalid_api_key, or INVALID_ARGUMENT with a message naming the API key. The
// message is used for that test only and then dropped.
func readChatError(b []byte) (typ string, badKey bool) {
	type env struct {
		Error *struct {
			Type    string `json:"type"`
			Code    any    `json:"code"`
			Status  string `json:"status"`
			Message string `json:"message"`
			Details []struct {
				Reason string `json:"reason"`
			} `json:"details"`
		} `json:"error"`
	}
	var e env
	if json.Unmarshal(b, &e) != nil {
		var arr []env
		if json.Unmarshal(b, &arr) != nil || len(arr) == 0 {
			return "", false
		}
		e = arr[0]
	}
	if e.Error == nil {
		return "", false
	}
	er := e.Error
	code, _ := er.Code.(string)
	for _, s := range []string{er.Type, code, er.Status} {
		if s != "" {
			typ = clip(s)
			break
		}
	}
	for _, d := range er.Details {
		if d.Reason == "API_KEY_INVALID" {
			badKey = true
		}
	}
	if code == "invalid_api_key" || (er.Status == "INVALID_ARGUMENT" && strings.Contains(strings.ToLower(er.Message), "api key")) {
		badKey = true
	}
	return typ, badKey
}

// clip keeps a provider's error code or type short and on one line, cut
// without splitting a character.
func clip(s string) string {
	return strings.Map(func(r rune) rune {
		if r < 0x20 || r == 0x7f {
			return -1
		}
		return r
	}, textutil.Truncate(s, 64))
}
