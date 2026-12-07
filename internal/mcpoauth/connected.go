package mcpoauth

import (
	"context"
	"encoding/json"

	"github.com/OpenTodoApp/opentodo/internal/store"
)

// Connected apps (OpenSpec change connected-apps-list): the grants a person
// gave AI apps, listed in Settings next to the signed-in OpenTodo apps so they
// can see and disconnect them.

// ConnectedGrant is one of a person's live grants with what Settings shows.
type ConnectedGrant struct {
	Grant
	// ClientName is the client's DisplayName: for a self-registered client its
	// platform, never the name the registrant chose.
	ClientName string
	// LastUsedAt is the later of the last exchange and the access token's last
	// request; 0 when neither happened.
	LastUsedAt int64
}

// ConnectedGrants lists userID's grants that are neither revoked nor expired,
// most recently used first. The last exchange is when the current access token
// was minted: its expiry less AccessTTL.
func (s *Store) ConnectedGrants(ctx context.Context, userID string) ([]ConnectedGrant, error) {
	out, err := store.AppendRows(ctx, s.db, []ConnectedGrant{}, func(row store.Scanner) (ConnectedGrant, error) {
		var c ConnectedGrant
		var client Client
		var redirects string
		var dynamic int
		g := &c.Grant
		if err := row.Scan(&g.ID, &g.ClientID, &g.UserID, &g.Scope, &g.TokenID, &g.AccessExpiresAt, &g.RefreshExpiresAt, &g.RevokedAt, &g.CreatedAt,
			&client.Name, &dynamic, &redirects, &c.LastUsedAt); err != nil {
			return c, err
		}
		client.Dynamic = dynamic != 0
		if err := json.Unmarshal([]byte(redirects), &client.RedirectURIs); err != nil {
			return c, err
		}
		c.ClientName = client.DisplayName()
		return c, nil
	}, `SELECT g.id,g.client_id,g.user_id,g.scope,g.token_id,g.access_expires_at,g.refresh_expires_at,g.revoked_at,g.created_at,
		c.name,c.dynamic,c.redirect_uris,
		MAX(CASE WHEN g.access_expires_at > 0 THEN g.access_expires_at - ? ELSE 0 END, COALESCE(t.last_used_at, 0)) AS used
		FROM mcp_oauth_grant g JOIN mcp_oauth_client c ON c.id = g.client_id LEFT JOIN api_tokens t ON t.id = g.token_id
		WHERE g.user_id = ? AND g.revoked_at = 0 AND g.refresh_expires_at >= ?
		ORDER BY used DESC, g.created_at DESC, g.id`, AccessTTL.Milliseconds(), userID, s.now().UnixMilli())
	if err != nil {
		return nil, err
	}
	for i := range out {
		g, err := s.withWorkspaces(ctx, out[i].Grant)
		if err != nil {
			return nil, err
		}
		out[i].Grant = g
	}
	return out, nil
}
