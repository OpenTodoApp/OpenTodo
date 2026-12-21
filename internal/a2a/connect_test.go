package a2a_test

import (
	"context"
	"errors"
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/a2a"
	"github.com/OpenTodoApp/opentodo/internal/a2a/a2atest"
)

func TestConnectFetchesCardStoresCredentialWriteOnly(t *testing.T) {
	e := setup(t)
	ctx := context.Background()
	ag := e.ag
	if err := e.st.DeleteConnection(ctx, agent); err != nil {
		t.Fatal(err)
	}
	tok := "new-secret"
	c, err := e.w.Connect(ctx, agent, ag.CardURL(), &tok)
	if err != nil {
		t.Fatalf("connect: %v", err)
	}
	if c.EndpointURL != ag.Endpoint() || !c.CredentialSet || !c.Enabled {
		t.Fatalf("connection = %+v", c)
	}
	if got, _ := e.w.Tokens.Get(agent); got != "new-secret" {
		t.Fatalf("stored credential = %q", got)
	}
}

func TestConnectRefusesEmptyCredentialAndKeepsWhenNil(t *testing.T) {
	e := setup(t)
	ctx := context.Background()
	empty := ""
	if _, err := e.w.Connect(ctx, agent, e.ag.CardURL(), &empty); !errors.Is(err, a2a.ErrCredentialRequired) {
		t.Fatalf("empty token: err = %v, want ErrCredentialRequired", err)
	}
	// Changing only the card keeps the stored credential.
	if _, err := e.w.Connect(ctx, agent, e.ag.CardURL(), nil); err != nil {
		t.Fatalf("connect without a token: %v", err)
	}
	if got, _ := e.w.Tokens.Get(agent); got != "tok" {
		t.Fatalf("credential changed to %q", got)
	}
}

func TestConnectWithBadCardSavesNothing(t *testing.T) {
	e := setup(t)
	ctx := context.Background()
	if err := e.st.DeleteConnection(ctx, agent); err != nil {
		t.Fatal(err)
	}
	tok := "x"
	if _, err := e.w.Connect(ctx, agent, e.ag.Srv.URL+"/not-a-card", &tok); err == nil {
		t.Fatal("expected a card error")
	}
	if c, _ := e.st.Connection(ctx, agent); c != nil {
		t.Fatal("a failed card check left a connection behind")
	}
	if got, _ := e.w.Tokens.Get(agent); got != "tok" {
		t.Fatalf("a failed card check changed the credential to %q", got)
	}
}

func TestDisconnectCancelsOpenWorkAndRemovesCredential(t *testing.T) {
	e := setup(t)
	ctx := context.Background()
	e.ops.setTask("t1", map[string]any{"title": "Ship it", "assignee_id": agent})
	e.assign(t, "t1")
	e.runOnce()
	if err := e.w.Disconnect(ctx, agent); err != nil {
		t.Fatal(err)
	}
	if len(e.ag.Canceled()) != 1 {
		t.Fatalf("open delegation not canceled on disconnect: %v", e.ag.Canceled())
	}
	if c, _ := e.st.Connection(ctx, agent); c != nil {
		t.Fatal("connection still stored")
	}
	if got, _ := e.w.Tokens.Get(agent); got != "" {
		t.Fatal("credential still stored")
	}
}

// The stored credential goes only to the endpoint it was entered for: a card at
// another origin, without a token, is refused and the connection is unchanged.
func TestConnectToAnotherOriginNeedsItsToken(t *testing.T) {
	e := setup(t)
	ctx := context.Background()
	other := a2atest.New(t)
	if _, err := e.w.Connect(ctx, agent, other.CardURL(), nil); !errors.Is(err, a2a.ErrCredentialRequired) {
		t.Fatalf("another origin without a token: err = %v, want ErrCredentialRequired", err)
	}
	if c, _ := e.st.Connection(ctx, agent); c == nil || c.EndpointURL != e.ag.Endpoint() {
		t.Fatalf("connection changed: %+v", c)
	}
	tok := "other-secret"
	if _, err := e.w.Connect(ctx, agent, other.CardURL(), &tok); err != nil {
		t.Fatalf("another origin with its token: %v", err)
	}
}
