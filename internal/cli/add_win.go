package cli

import "context"

// logWin readies `ot add --done`: created completed now in the one request (the
// server records who completed it), without a rule. An agent token may not create a
// task already completed (GitHub issue 3648): it reports true, and the task is
// created open and completed right after, as `ot done` does.
func (a *App) logWin(ctx context.Context, c *client, body map[string]any) bool {
	delete(body, "recurrence")
	if a.agentToken(ctx, c) {
		return true
	}
	body["completed_at"] = a.Now().UnixMilli()
	return false
}

// completeCreated completes the task `ot add --done` just created with an agent
// token (when after is set; else it returns raw as it is); with an idempotency key K
// the request sends K.done.
func (a *App) completeCreated(ctx context.Context, c *client, after bool, raw []byte, id string, keyed bool, key string) ([]byte, error) {
	if !after {
		return raw, nil
	}
	var headers map[string]string
	if keyed {
		headers = map[string]string{"Idempotency-Key": key + ".done"}
	}
	raw, _, err := c.do(ctx, "PATCH", "/tasks/"+id, map[string]any{"completed_at": a.Now().UnixMilli()}, headers)
	return raw, err
}

// agentToken reports whether this run authenticates with an agent token, learning
// the scope from GET /api/v1/me once per run as the write gate does.
func (a *App) agentToken(ctx context.Context, c *client) bool {
	if a.gate == nil || c.token == "" {
		return false
	}
	if !a.gate.scopeKnown {
		_, cred, err := c.meAuth(ctx)
		if err != nil {
			return false
		}
		a.gate.cred, a.gate.scopeKnown = cred, true
	}
	return a.gate.cred.Scope == "agent"
}
