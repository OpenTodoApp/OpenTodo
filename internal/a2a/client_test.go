package a2a_test

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/a2a"
	"github.com/OpenTodoApp/opentodo/internal/a2a/a2atest"
	"github.com/OpenTodoApp/opentodo/internal/outbound"
)

// allowLoopback lets the client reach the httptest agent on 127.0.0.1, as an
// owner would for a local agent. The always-denied ranges stay refused.
func allowLoopback() *a2a.Client {
	return a2a.NewClient(func(context.Context) bool { return true })
}

func TestFetchCardFindsHTTPJSON10(t *testing.T) {
	ag := a2atest.New(t)
	card, err := allowLoopback().FetchCard(context.Background(), ag.CardURL())
	if err != nil {
		t.Fatalf("fetch card: %v", err)
	}
	ep, ok := card.Endpoint()
	if !ok || ep != ag.Endpoint() {
		t.Fatalf("endpoint = %q, %v; want %q", ep, ok, ag.Endpoint())
	}
}

func TestFetchCardFindsJSONRPC10WhenOnlySupported(t *testing.T) {
	ag := a2atest.New(t)
	ag.JSONRPCOnly = true
	card, err := allowLoopback().FetchCard(context.Background(), ag.CardURL())
	if err != nil {
		t.Fatalf("fetch card: %v", err)
	}
	iface, ok := card.SelectedInterface()
	if !ok || iface.ProtocolBinding != a2a.JSONRPCBinding || iface.URL != ag.JSONRPCEndpoint() {
		t.Fatalf("selected interface = %+v, %v; want JSONRPC at %q", iface, ok, ag.JSONRPCEndpoint())
	}
}

func TestFetchCardPrefersHTTPJSONWhenBothAreAdvertised(t *testing.T) {
	ag := a2atest.New(t)
	ag.IncludeJSONRPC = true
	card, err := allowLoopback().FetchCard(context.Background(), ag.CardURL())
	if err != nil {
		t.Fatalf("fetch card: %v", err)
	}
	iface, ok := card.SelectedInterface()
	if !ok || iface.ProtocolBinding != a2a.Binding || iface.URL != ag.Endpoint() {
		t.Fatalf("selected interface = %+v, %v; want HTTP+JSON at %q", iface, ok, ag.Endpoint())
	}
}

func TestFetchCardRefusesCardWithoutA2A10(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"name":"Old","supportedInterfaces":[{"url":"https://x.example/a2a","protocolBinding":"JSONRPC","protocolVersion":"0.3"}]}`))
	}))
	defer srv.Close()
	_, err := allowLoopback().FetchCard(context.Background(), srv.URL)
	if !errors.Is(err, a2a.ErrNoEndpoint) {
		t.Fatalf("err = %v, want ErrNoEndpoint", err)
	}
}

func TestFetchCardRefusesPrivateTargetByDefault(t *testing.T) {
	ag := a2atest.New(t)
	// No owner allowance: the loopback address is a private target.
	_, err := a2a.NewClient(nil).FetchCard(context.Background(), ag.CardURL())
	if err == nil || !strings.Contains(err.Error(), outbound.ErrPrivateTarget.Error()) {
		t.Fatalf("err = %v, want a private target refusal", err)
	}
}

func TestSendGetAndCancelSendVersionAndToken(t *testing.T) {
	ag := a2atest.New(t)
	ag.Token = "secret-token"
	c := allowLoopback()
	ctx := context.Background()
	msg := a2a.Message{MessageID: "del-1", Role: a2a.RoleUser, Parts: []a2a.Part{{Text: "Pay the gas bill"}}}

	res, err := c.SendMessage(ctx, ag.Endpoint(), "secret-token", msg)
	if err != nil || res.Task == nil {
		t.Fatalf("send: %v, %+v", err, res)
	}
	if res.Task.Status.State != a2a.StateSubmitted {
		t.Fatalf("state = %q, want submitted", res.Task.Status.State)
	}

	got, err := c.GetTask(ctx, ag.Endpoint(), "secret-token", res.Task.ID)
	if err != nil || got.ID != res.Task.ID {
		t.Fatalf("get: %v, %+v", err, got)
	}

	canceled, err := c.CancelTask(ctx, ag.Endpoint(), "secret-token", res.Task.ID)
	if err != nil || canceled.Status.State != a2a.StateCanceled {
		t.Fatalf("cancel: %v, state %q", err, canceled.Status.State)
	}

	for _, v := range ag.Versions() {
		if v != "1.0" {
			t.Fatalf("A2A-Version header = %q on a request, want 1.0", v)
		}
	}
	if sends := ag.Sends(); len(sends) != 1 || sends[0].MessageID != "del-1" || sends[0].Parts[0].Text != "Pay the gas bill" {
		t.Fatalf("agent received %+v", sends)
	}
}

func TestJSONRPCBindingSendGetAndCancel(t *testing.T) {
	ag := a2atest.New(t)
	ag.JSONRPCOnly = true
	ag.Token = "secret-token"
	c := allowLoopback().WithBinding(a2a.JSONRPCBinding)
	ctx := context.Background()
	msg := a2a.Message{MessageID: "del-rpc", Role: a2a.RoleUser, Parts: []a2a.Part{{Text: "Pay the gas bill"}}}

	res, err := c.SendMessage(ctx, ag.JSONRPCEndpoint(), "secret-token", msg)
	if err != nil || res.Task == nil {
		t.Fatalf("JSON-RPC send: %v, %+v", err, res)
	}
	got, err := c.GetTask(ctx, ag.JSONRPCEndpoint(), "secret-token", res.Task.ID)
	if err != nil || got.ID != res.Task.ID {
		t.Fatalf("JSON-RPC get: %v, %+v", err, got)
	}
	canceled, err := c.CancelTask(ctx, ag.JSONRPCEndpoint(), "secret-token", res.Task.ID)
	if err != nil || canceled.Status.State != a2a.StateCanceled {
		t.Fatalf("JSON-RPC cancel: %v, state %q", err, canceled.Status.State)
	}
	if got := ag.RPCMethods(); !reflect.DeepEqual(got, []string{"SendMessage", "GetTask", "CancelTask"}) {
		t.Fatalf("JSON-RPC methods = %v", got)
	}
	for _, r := range ag.Requests() {
		if r.Version != "1.0" || r.ContentType != "application/json" || r.Accept != "application/json" || r.Authorization != "Bearer secret-token" {
			t.Fatalf("JSON-RPC request headers = %+v", r)
		}
	}
	if sends := ag.Sends(); len(sends) != 1 || sends[0].MessageID != "del-rpc" || sends[0].Parts[0].Text != "Pay the gas bill" {
		t.Fatalf("agent received %+v", sends)
	}
}

func TestWrongTokenIsAnHTTPError(t *testing.T) {
	ag := a2atest.New(t)
	ag.Token = "right"
	_, err := allowLoopback().SendMessage(context.Background(), ag.Endpoint(), "wrong",
		a2a.Message{MessageID: "m", Role: a2a.RoleUser, Parts: []a2a.Part{{Text: "x"}}})
	var he *a2a.HTTPError
	if !errors.As(err, &he) || he.Status != http.StatusUnauthorized {
		t.Fatalf("err = %v, want HTTP 401", err)
	}
}

// A dropped answer is the timeout case: the agent has the message, the client
// does not know. Retrying with the same messageId must reach the same task.
func TestRetryAfterDroppedAnswerReusesDelegationID(t *testing.T) {
	ag := a2atest.New(t)
	ag.DropNextSend = true
	c := allowLoopback()
	ctx := context.Background()
	msg := a2a.Message{MessageID: "del-retry", Role: a2a.RoleUser, Parts: []a2a.Part{{Text: "Book the dentist"}}}

	if _, err := c.SendMessage(ctx, ag.Endpoint(), "", msg); err == nil {
		t.Fatal("first send should fail when the answer is dropped")
	}
	first := ag.TaskFor("del-retry")
	res, err := c.SendMessage(ctx, ag.Endpoint(), "", msg)
	if err != nil || res.Task == nil {
		t.Fatalf("retry: %v", err)
	}
	if res.Task.ID != first || first == "" {
		t.Fatalf("retry made task %q, want the first task %q", res.Task.ID, first)
	}
	for _, s := range ag.Sends() {
		if s.MessageID != "del-retry" {
			t.Fatalf("an attempt sent messageId %q", s.MessageID)
		}
	}
}

func TestCancelRefusedIsNotCancelable(t *testing.T) {
	ag := a2atest.New(t)
	ag.RejectCancel = true
	c := allowLoopback()
	ctx := context.Background()
	res, err := c.SendMessage(ctx, ag.Endpoint(), "", a2a.Message{MessageID: "m1", Role: a2a.RoleUser, Parts: []a2a.Part{{Text: "x"}}})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := c.CancelTask(ctx, ag.Endpoint(), "", res.Task.ID); !errors.Is(err, a2a.ErrNotCancelable) {
		t.Fatalf("err = %v, want ErrNotCancelable", err)
	}
}

func TestJSONRPCErrorsMapToDelegationErrors(t *testing.T) {
	ag := a2atest.New(t)
	ag.JSONRPCOnly = true
	c := allowLoopback().WithBinding(a2a.JSONRPCBinding)
	if _, err := c.GetTask(context.Background(), ag.JSONRPCEndpoint(), "", "missing"); !errors.Is(err, a2a.ErrTaskNotFound) {
		t.Fatalf("get missing task: %v, want ErrTaskNotFound", err)
	}
	ag.RejectCancel = true
	created, err := c.SendMessage(context.Background(), ag.JSONRPCEndpoint(), "", a2a.Message{
		MessageID: "m1", Role: a2a.RoleUser, Parts: []a2a.Part{{Text: "x"}},
	})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := c.CancelTask(context.Background(), ag.JSONRPCEndpoint(), "", created.Task.ID); !errors.Is(err, a2a.ErrNotCancelable) {
		t.Fatalf("cancel refusal: %v, want ErrNotCancelable", err)
	}
}

func TestGetUnknownTaskIsNotFound(t *testing.T) {
	ag := a2atest.New(t)
	_, err := allowLoopback().GetTask(context.Background(), ag.Endpoint(), "", "nope")
	if !errors.Is(err, a2a.ErrTaskNotFound) {
		t.Fatalf("err = %v, want ErrTaskNotFound", err)
	}
}

func TestOversizedAnswerIsRefused(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"name":"` + strings.Repeat("a", a2a.MaxCardBytes+10) + `"}`))
	}))
	defer srv.Close()
	_, err := allowLoopback().FetchCard(context.Background(), srv.URL)
	if !errors.Is(err, a2a.ErrTooLarge) {
		t.Fatalf("err = %v, want ErrTooLarge", err)
	}
}

func TestBuildMessageCarriesOnlyTheBrief(t *testing.T) {
	msg, err := a2a.BuildMessage("del-9", a2a.Brief{
		Title: "Renew passport", Project: "Admin", Due: "2026-12-20", Description: "Form DS-11 at the post office",
	})
	if err != nil {
		t.Fatal(err)
	}
	if msg.MessageID != "del-9" || msg.Role != a2a.RoleUser || len(msg.Parts) != 1 || msg.TaskID != "" || msg.ContextID != "" {
		t.Fatalf("unexpected envelope %+v", msg)
	}
	want := "Task: Renew passport\nProject: Admin\nDue: 2026-12-20\n\nForm DS-11 at the post office"
	if msg.Parts[0].Text != want {
		t.Fatalf("text = %q, want %q", msg.Parts[0].Text, want)
	}
}

func TestBuildMessageRefusesEncryptedProject(t *testing.T) {
	_, err := a2a.BuildMessage("m", a2a.Brief{Title: "secret", Encrypted: true})
	if !errors.Is(err, a2a.ErrEncryptedProject) {
		t.Fatalf("err = %v, want ErrEncryptedProject", err)
	}
}

func TestBuildMessageTruncatesDescription(t *testing.T) {
	long := strings.Repeat("é", a2a.MaxDescription+500)
	msg, err := a2a.BuildMessage("m", a2a.Brief{Title: "t", Description: long})
	if err != nil {
		t.Fatal(err)
	}
	text := msg.Parts[0].Text
	body, ok := strings.CutPrefix(text, "Task: t\n\n")
	if !ok {
		t.Fatalf("unexpected text prefix %q", text[:20])
	}
	if !strings.HasSuffix(body, "\n\n[description truncated]") {
		t.Fatal("a cut description must carry the truncation marker")
	}
	kept := strings.TrimSuffix(body, "\n\n[description truncated]")
	if n := len([]rune(kept)); n != a2a.MaxDescription {
		t.Fatalf("kept %d characters, want %d", n, a2a.MaxDescription)
	}
}
