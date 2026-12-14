package a2a

import (
	"context"
	"errors"
	"fmt"
	"net/url"
	"strings"
)

// ErrAgentCard wraps a failure to read or accept an agent's Agent Card: the
// URL, the fetch, the size, or the protocol version. Other errors are ours.
var ErrAgentCard = errors.New("agent card")

// ErrCredentialRequired: a connection needs a credential before it can delegate.
var ErrCredentialRequired = errors.New("a token is required for an A2A connection")

// Connect sets up or changes an agent account's connection (spec "Connection
// setup"). It fetches the Agent Card at cardURL, checks it offers a supported A2A 1.0 binding,
// and saves the endpoint. token is write-only: nil keeps the stored credential,
// any other value replaces it ("" is refused: a connection needs one). Nothing
// is saved when the card check fails, so a bad URL never leaves a half-made
// connection.
func (w *Worker) Connect(ctx context.Context, agentID, cardURL string, token *string) (Connection, error) {
	if token != nil && *token == "" {
		return Connection{}, ErrCredentialRequired
	}
	card, err := w.Client.FetchCard(ctx, cardURL)
	if err != nil {
		return Connection{}, fmt.Errorf("%w: %w", ErrAgentCard, err)
	}
	selected, ok := card.SelectedInterface()
	if !ok {
		return Connection{}, ErrNoEndpoint
	}
	endpoint := selected.URL
	prev, err := w.Store.Connection(ctx, agentID)
	if err != nil {
		return Connection{}, err
	}
	// The stored credential goes only to the endpoint it was entered for: a card
	// that moves the connection to another origin comes with its own token.
	if token == nil && prev != nil && !sameOrigin(prev.EndpointURL, endpoint) {
		return Connection{}, ErrCredentialRequired
	}
	if token != nil {
		if *token == "" {
			err = w.Tokens.Delete(agentID)
		} else {
			err = w.Tokens.Set(agentID, *token)
		}
		if err != nil {
			return Connection{}, err
		}
	}
	stored, err := w.Tokens.Get(agentID)
	if err != nil {
		return Connection{}, err
	}
	// Delegations carry the credential as a bearer token (the worker sends none
	// without one), so a connection without one would only fail later.
	if stored == "" {
		return Connection{}, ErrCredentialRequired
	}
	now := w.Store.Now()
	c := Connection{AgentUserID: agentID, CardURL: cardURL, EndpointURL: endpoint, ProtocolBinding: selected.ProtocolBinding, CredentialSet: stored != "",
		Enabled: true, LastOKAt: now.UnixMilli(), CreatedAt: now.UnixMilli()}
	if prev != nil {
		// A changed card or token keeps the owner's choice to pause the connection.
		c.CreatedAt, c.Enabled = prev.CreatedAt, prev.Enabled
	}
	if err := w.Store.SaveConnection(ctx, c); err != nil {
		return Connection{}, err
	}
	return c, nil
}

// Disconnect removes an agent account's connection: its open delegations are
// cancelled first (spec "Cancellation"), then the connection and its credential
// go. It is a no-op for an agent with no connection.
func (w *Worker) Disconnect(ctx context.Context, agentID string) error {
	if err := w.CancelAgent(ctx, agentID, "connection removed"); err != nil {
		return err
	}
	if err := w.Store.DeleteConnection(ctx, agentID); err != nil {
		return err
	}
	return w.Tokens.Delete(agentID)
}

// sameOrigin reports whether two endpoint addresses share scheme and host.
func sameOrigin(a, b string) bool {
	ua, errA := url.Parse(a)
	ub, errB := url.Parse(b)
	return errA == nil && errB == nil && ua.Host != "" &&
		strings.EqualFold(ua.Scheme, ub.Scheme) && strings.EqualFold(ua.Host, ub.Host)
}
