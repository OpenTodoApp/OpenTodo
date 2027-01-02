// Package mcpoauth is the storage and the cryptography of the OAuth 2.1
// authorization server in front of the MCP endpoint (OpenSpec change
// `mcp-oauth`): registered clients, single-use authorization codes, grants with
// a refresh token that rotates on every use (except for Google's connector,
// whose guide requires the same token back), reuse detection, and the PKCE
// check.
//
// It also holds the app sign-in of the OpenTodo app (app.go): a built-in
// public client, the `app` scope and one rotating grant per device.
//
// It holds no HTTP and no policy: internal/httpapi owns the endpoints and mints
// the access tokens through internal/auth, so an OAuth access token is an
// ordinary API token (design D2).
package mcpoauth

import (
	"context"
	"crypto/sha256"
	"crypto/subtle"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/ids"
	"github.com/OpenTodoApp/opentodo/internal/store"
	"github.com/OpenTodoApp/opentodo/internal/textutil"
)

// Scopes a client may hold (design D7). They are the API token scopes the MCP
// endpoint already understands: `read` reaches the read tools, `agent` reaches
// the write tools behind the owner's and the person's switches.
const (
	ScopeRead  = "read"
	ScopeAgent = "agent"
)

// CodeTTL is how long a pending authorization may be exchanged (design D4).
const CodeTTL = 60 * time.Second

// AccessTTL is the lifetime of an access token minted by an exchange
// (design D6).
const AccessTTL = time.Hour

// RefreshTTL is the lifetime of a grant's refresh token. Every refresh starts
// it again: a rotating client gets a new token with the full lifetime, and a
// Google connector keeps its token with the expiry extended (design D6,
// mcp-oauth-refresh-rotation).
const RefreshTTL = 180 * 24 * time.Hour

// LostAnswerTTL is how long a device may ask again for an answer that got
// lost, counted from the first time it was answered (device-lost-answer D1).
// Short, because a copied refresh token can use that time too.
const LostAnswerTTL = 5 * time.Minute

var (
	// ErrNotFound is an unknown client, code or grant.
	ErrNotFound = errors.New("not found")
	// ErrBadSecret is a client id whose secret does not match.
	ErrBadSecret = errors.New("the client secret is wrong")
	// ErrExpired is a code or grant past its expiry.
	ErrExpired = errors.New("expired")
	// ErrRevoked is a grant that was revoked.
	ErrRevoked = errors.New("revoked")
	// ErrInvalidScope is a scope other than read or agent.
	ErrInvalidScope = errors.New("scope must be read or agent")
	// ErrInvalidRedirect is a redirect address this client may not use.
	ErrInvalidRedirect = errors.New("the redirect address is not registered for this client")
	// ErrReused is a refresh token that was already exchanged for a newer one.
	ErrReused = errors.New("the refresh token was already used")
)

// ValidScope reports whether scope may be given to a client.
func ValidScope(scope string) bool { return scope == ScopeRead || scope == ScopeAgent }

// Client is one registered OAuth client. The secret is never carried here.
type Client struct {
	ID           string   `json:"id"`
	Name         string   `json:"name"`
	RedirectURIs []string `json:"redirect_uris"`
	Scope        string   `json:"scope"`
	Dynamic      bool     `json:"dynamic"`
	CreatedBy    string   `json:"created_by"`
	CreatedAt    int64    `json:"created_at"`
	LastUsedAt   *int64   `json:"last_used_at"`
	// SecretSet reports a stored secret without revealing it.
	SecretSet bool `json:"secret_set"`

	secretHash string
}

// Code is one pending authorization (design D4).
type Code struct {
	ClientID    string
	UserID      string
	RedirectURI string
	Scope       string
	Challenge   string
	ExpiresAt   int64
	// Workspaces limits the authorization to these workspaces (token-workspaces
	// D5); nil means every workspace.
	Workspaces []string
}

// Grant is one person's authorization of one client (design D6).
type Grant struct {
	ID               string
	ClientID         string
	UserID           string
	Scope            string
	TokenID          string
	AccessExpiresAt  int64
	RefreshExpiresAt int64
	RevokedAt        int64
	CreatedAt        int64
	// Workspaces limits every access token of the grant (token-workspaces D5);
	// nil means every workspace.
	Workspaces []string
}

// Revoked reports whether the grant was revoked.
func (g Grant) Revoked() bool { return g.RevokedAt > 0 }

// RotatesRefresh reports whether a refresh gives this client a new refresh token
// and retires the one it sent (mcp-oauth-refresh-rotation). Every client
// rotates except one registered only for addresses of a platform that keeps
// its refresh token, which is Google's connector alone: Google's guide for
// connected apps requires the same refresh token back on a refresh, and a
// rotation would unlink Gemini (mcp-oauth-connector-redirects D5).
func (c Client) RotatesRefresh() bool {
	if len(c.RedirectURIs) == 0 {
		return true
	}
	for _, r := range c.RedirectURIs {
		if !keepsRefreshEntry(r) {
			return true
		}
	}
	return false
}

// Store is the OAuth state in the database.
type Store struct {
	db  *sql.DB
	now func() time.Time
}

// New returns a store over db. The clock is the server's time source; tests
// replace it through SetClock.
func New(db *sql.DB) *Store {
	return &Store{db: db, now: time.Now}
}

// SetClock replaces the time source (tests).
func (s *Store) SetClock(now func() time.Time) {
	if now != nil {
		s.now = now
	}
}

// HashSecret is how client secrets, codes and refresh tokens are stored:
// SHA-256 hex, so a database dump carries nothing replayable (design D9).
func HashSecret(plain string) string {
	sum := sha256.Sum256([]byte(plain))
	return hex.EncodeToString(sum[:])
}

// CreateClient registers a client. A client whose redirect addresses are all
// RFC 8252 loopback addresses is public: it holds no secret and authenticates
// with PKCE alone, and the returned secret is empty. Any other client is
// confidential; its secret is returned exactly once and only its hash is
// stored.
func (s *Store) CreateClient(ctx context.Context, name string, redirects []string, scope string, dynamic bool, createdBy string) (Client, string, error) {
	if !ValidScope(scope) {
		return Client{}, "", ErrInvalidScope
	}
	name = textutil.Truncate(strings.TrimSpace(name), 100)
	if name == "" {
		name = "MCP client"
	}
	redirects = cleanRedirects(redirects)
	if len(redirects) == 0 {
		return Client{}, "", ErrInvalidRedirect
	}
	encoded, err := json.Marshal(redirects)
	if err != nil {
		return Client{}, "", err
	}
	c := Client{
		ID:           ids.New(),
		Name:         name,
		RedirectURIs: redirects,
		Scope:        scope,
		Dynamic:      dynamic,
		CreatedBy:    createdBy,
		CreatedAt:    s.now().UnixMilli(),
	}
	plain := ""
	if !allLoopbackRedirects(redirects) {
		plain = ids.Secret(32)
		c.secretHash = HashSecret(plain)
		c.SecretSet = true
	}
	_, err = s.db.ExecContext(ctx, `INSERT INTO mcp_oauth_client(id,name,secret_hash,redirect_uris,scope,dynamic,created_by,created_at)
		VALUES(?,?,?,?,?,?,?,?)`,
		c.ID, c.Name, c.secretHash, string(encoded), c.Scope, boolInt(c.Dynamic), c.CreatedBy, c.CreatedAt)
	if err != nil {
		return Client{}, "", err
	}
	return c, plain, nil
}

// Client reads one client by id.
func (s *Store) Client(ctx context.Context, id string) (Client, error) {
	row := s.db.QueryRowContext(ctx, `SELECT id,name,secret_hash,redirect_uris,scope,dynamic,created_by,created_at,last_used_at
		FROM mcp_oauth_client WHERE id = ?`, id)
	return scanClient(row)
}

// Authenticate authenticates a client at the token or revocation endpoint. A
// confidential client's secret is checked in constant time; a public loopback
// client has no secret and is identified by its client id alone. Both PKCE at
// the code exchange and the public client's lack of a secret are enforced; the
// built-in app client never authenticates here.
func (s *Store) Authenticate(ctx context.Context, id, secret string) (Client, error) {
	c, err := s.Client(ctx, id)
	if err != nil {
		return Client{}, err
	}
	if c.Public() {
		if secret != "" {
			return Client{}, ErrBadSecret
		}
		return c, nil
	}
	if c.secretHash == "" || secret == "" {
		return Client{}, ErrBadSecret
	}
	if subtle.ConstantTimeCompare([]byte(HashSecret(secret)), []byte(c.secretHash)) != 1 {
		return Client{}, ErrBadSecret
	}
	return c, nil
}

// ListClients returns every client, newest first, leaving out the app's
// built-in one.
func (s *Store) ListClients(ctx context.Context) ([]Client, error) {
	return store.AppendRows(ctx, s.db, []Client{}, scanClient, `SELECT id,name,secret_hash,redirect_uris,scope,dynamic,created_by,created_at,last_used_at
		FROM mcp_oauth_client WHERE id <> ? ORDER BY created_at DESC`, AppClientID)
}

// IssuedToken names an access token a grant was minted for and the person it
// belongs to, which is what revoking it needs.
type IssuedToken struct {
	TokenID string
	UserID  string
}

// DeleteClient removes a client and every grant and code issued for it in one
// transaction, returning the access tokens the caller has to revoke (design
// D8). A refresh that races it cannot attach a new token to a grant that is
// gone: SwapGrantToken finds no row and the caller drops what it minted.
func (s *Store) DeleteClient(ctx context.Context, id string) ([]IssuedToken, error) {
	if id == AppClientID {
		return nil, ErrNotFound
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	tokens, err := store.AppendRows(ctx, tx, nil, func(row store.Scanner) (IssuedToken, error) {
		var t IssuedToken
		err := row.Scan(&t.TokenID, &t.UserID)
		return t, err
	}, `SELECT token_id,user_id FROM mcp_oauth_grant WHERE client_id = ? AND token_id <> ''`, id)
	if err != nil {
		return nil, err
	}
	for _, q := range []string{`DELETE FROM mcp_oauth_grant WHERE client_id = ?`, `DELETE FROM mcp_oauth_code WHERE client_id = ?`} {
		if _, err := tx.ExecContext(ctx, q, id); err != nil {
			return nil, err
		}
	}
	res, err := tx.ExecContext(ctx, `DELETE FROM mcp_oauth_client WHERE id = ?`, id)
	if err != nil {
		return nil, err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return nil, ErrNotFound
	}
	return tokens, tx.Commit()
}

// MaxDynamicClients caps the clients dynamic registration may hold at once
// (design D3): registration is anonymous, so the cap is what keeps a script
// from growing the table and the owner's client list without bound.
const MaxDynamicClients = 200

// StaleDynamicClient is how long a dynamically registered client may sit with
// no grant before registration removes it.
const StaleDynamicClient = 24 * time.Hour

// PruneDynamicClients removes dynamically registered clients that nobody has
// authorized within StaleDynamicClient, and reports how many dynamic clients
// remain.
func (s *Store) PruneDynamicClients(ctx context.Context) (int, error) {
	cutoff := s.now().Add(-StaleDynamicClient).UnixMilli()
	if _, err := s.db.ExecContext(ctx, `DELETE FROM mcp_oauth_client WHERE dynamic = 1 AND created_at < ?
		AND id NOT IN (SELECT client_id FROM mcp_oauth_grant)`, cutoff); err != nil {
		return 0, err
	}
	var n int
	err := s.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM mcp_oauth_client WHERE dynamic = 1`).Scan(&n)
	return n, err
}

// TouchClient records that a client authenticated, at most once a minute, so
// the settings list can show it was in use.
func (s *Store) TouchClient(ctx context.Context, id string) {
	now := s.now().UnixMilli()
	_, _ = s.db.ExecContext(ctx, `UPDATE mcp_oauth_client SET last_used_at = ?
		WHERE id = ? AND (last_used_at IS NULL OR last_used_at < ?)`, now, id, now-int64(time.Minute/time.Millisecond))
}

// CreateCode stores a pending authorization and returns the plain code, which
// is never stored (design D4).
func (s *Store) CreateCode(ctx context.Context, c Code) (string, error) {
	if !ValidScope(c.Scope) {
		return "", ErrInvalidScope
	}
	plain := ids.Secret(32)
	c.ExpiresAt = s.now().Add(CodeTTL).UnixMilli()
	_, err := s.db.ExecContext(ctx, `INSERT INTO mcp_oauth_code(code_hash,client_id,user_id,redirect_uri,scope,challenge,expires_at)
		VALUES(?,?,?,?,?,?,?)`,
		HashSecret(plain), c.ClientID, c.UserID, c.RedirectURI, c.Scope, c.Challenge, c.ExpiresAt)
	if err != nil {
		return "", err
	}
	for _, ws := range c.Workspaces {
		if _, err := s.db.ExecContext(ctx, `INSERT OR IGNORE INTO mcp_oauth_code_workspaces(code_hash,workspace_id) VALUES(?,?)`, HashSecret(plain), ws); err != nil {
			return "", err
		}
	}
	_, _ = s.db.ExecContext(ctx, `DELETE FROM mcp_oauth_code WHERE expires_at < ?`, s.now().Add(-time.Hour).UnixMilli())
	return plain, nil
}

// ConsumeCode takes a pending authorization and deletes it in the same
// statement, so a code cannot be replayed by a racing request.
func (s *Store) ConsumeCode(ctx context.Context, plain string) (Code, error) {
	var c Code
	row := s.db.QueryRowContext(ctx, `DELETE FROM mcp_oauth_code WHERE code_hash = ?
		RETURNING client_id,user_id,redirect_uri,scope,challenge,expires_at`, HashSecret(plain))
	if err := row.Scan(&c.ClientID, &c.UserID, &c.RedirectURI, &c.Scope, &c.Challenge, &c.ExpiresAt); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return Code{}, ErrNotFound
		}
		return Code{}, err
	}
	ws, err := s.idList(ctx, `DELETE FROM mcp_oauth_code_workspaces WHERE code_hash = ? RETURNING workspace_id`, HashSecret(plain))
	if err != nil {
		return Code{}, err
	}
	if len(ws) > 0 {
		c.Workspaces = ws
	}
	if c.ExpiresAt < s.now().UnixMilli() {
		return Code{}, ErrExpired
	}
	return c, nil
}

// UpsertGrant authorizes a client for a person and returns a fresh refresh
// token. A second authorization of the same client by the same person reuses
// the grant row and replaces its refresh token, so the client always leaves the
// exchange with a usable one; unlike a refresh, a re-authorization is a
// deliberate act and may rotate (design D6). One statement, so two exchanges
// racing for the same person and client cannot both insert.
func (s *Store) UpsertGrant(ctx context.Context, clientID, userID, scope string, workspaces []string) (Grant, string, error) {
	if !ValidScope(scope) {
		return Grant{}, "", ErrInvalidScope
	}
	now := s.now()
	plain := ids.Secret(32)
	if workspaces != nil {
		plain = limitedRefreshPrefix + plain
	}
	refreshAt := now.Add(RefreshTTL).UnixMilli()
	if _, err := s.db.ExecContext(ctx, `INSERT INTO mcp_oauth_grant(id,client_id,user_id,scope,refresh_hash,access_expires_at,refresh_expires_at,created_at)
		VALUES(?,?,?,?,?,0,?,?)
		ON CONFLICT(client_id,user_id) DO UPDATE SET scope = excluded.scope, revoked_at = 0,
			refresh_hash = excluded.refresh_hash, refresh_expires_at = excluded.refresh_expires_at`,
		ids.New(), clientID, userID, scope, refreshHash(plain), refreshAt, now.UnixMilli()); err != nil {
		return Grant{}, "", err
	}
	g, err := s.grantFor(ctx, clientID, userID)
	if err != nil {
		return Grant{}, "", err
	}
	// The consent page's choice replaces the earlier one.
	if _, err := s.db.ExecContext(ctx, `DELETE FROM mcp_oauth_grant_workspaces WHERE grant_id = ?`, g.ID); err != nil {
		return Grant{}, "", err
	}
	for _, ws := range workspaces {
		if _, err := s.db.ExecContext(ctx, `INSERT OR IGNORE INTO mcp_oauth_grant_workspaces(grant_id,workspace_id) VALUES(?,?)`, g.ID, ws); err != nil {
			return Grant{}, "", err
		}
	}
	if g, err = s.withWorkspaces(ctx, g); err != nil {
		return Grant{}, "", err
	}
	// A deliberate authorization starts a new token family: the tokens the
	// earlier one exchanged are forgotten rather than held against it.
	if _, err := s.db.ExecContext(ctx, `DELETE FROM mcp_oauth_refresh_used WHERE grant_id = ?`, g.ID); err != nil {
		return Grant{}, "", err
	}
	return g, plain, nil
}

// grantFor reads the grant of a client and person.
func (s *Store) grantFor(ctx context.Context, clientID, userID string) (Grant, error) {
	row := s.db.QueryRowContext(ctx, `SELECT id,client_id,user_id,scope,token_id,access_expires_at,refresh_expires_at,COALESCE(revoked_at,0),created_at
		FROM mcp_oauth_grant WHERE client_id = ? AND user_id = ?`, clientID, userID)
	return s.scanGrantWS(ctx, row)
}

// GrantByRefresh resolves a plain refresh token.
func (s *Store) GrantByRefresh(ctx context.Context, plain string) (Grant, error) {
	row := s.db.QueryRowContext(ctx, `SELECT id,client_id,user_id,scope,token_id,access_expires_at,refresh_expires_at,COALESCE(revoked_at,0),created_at
		FROM mcp_oauth_grant WHERE refresh_hash = ?`, refreshHash(plain))
	return s.scanGrantWS(ctx, row)
}

// GrantByUsedRefresh resolves a refresh token that a rotating grant already
// exchanged for a newer one: the grant it belonged to, which is what reuse
// detection revokes. ErrNotFound for any other token.
func (s *Store) GrantByUsedRefresh(ctx context.Context, plain string) (Grant, error) {
	if plain == "" {
		return Grant{}, ErrNotFound
	}
	row := s.db.QueryRowContext(ctx, `SELECT g.id,g.client_id,g.user_id,g.scope,g.token_id,g.access_expires_at,g.refresh_expires_at,COALESCE(g.revoked_at,0),g.created_at
		FROM mcp_oauth_refresh_used u JOIN mcp_oauth_grant g ON g.id = u.grant_id WHERE u.refresh_hash = ?`, refreshHash(plain))
	return s.scanGrantWS(ctx, row)
}

// RotateRefresh replaces the grant's refresh token plain with a new one and
// remembers plain as used, in one transaction (mcp-oauth-refresh-rotation). It
// succeeds only while the grant is live and still holds plain: when another
// request exchanged plain first it answers ErrReused, and when the grant was
// revoked ErrRevoked, so two requests can never both rotate the same token.
// The new token's lifetime is RefreshTTL from now.
func (s *Store) RotateRefresh(ctx context.Context, grantID, plain string) (string, error) {
	return s.rotate(ctx, mcpTables, grantID, plain)
}

// grantTables names the tables of one kind of grant for rotate: the grants,
// the used refresh tokens, and the expression that is non-zero for a revoked
// grant.
type grantTables struct {
	grant, used, revoked string
	// successor keeps, with a used refresh token, the hash of the one given
	// for it (device-lost-answer D2). Only the devices' table has the column.
	successor bool
}

var (
	mcpTables = grantTables{grant: "mcp_oauth_grant", used: "mcp_oauth_refresh_used", revoked: "revoked_at"}
	appTables = grantTables{grant: "app_sign_in_grant", used: "app_sign_in_refresh_used", revoked: "0"}
)

// rotate is RotateRefresh over the tables of t.
func (s *Store) rotate(ctx context.Context, t grantTables, grantID, plain string) (string, error) {
	now := s.now()
	next := ids.Secret(32)
	if strings.HasPrefix(plain, limitedRefreshPrefix) {
		next = limitedRefreshPrefix + next // a limited grant stays one (token-workspaces D5)
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return "", err
	}
	defer tx.Rollback()
	res, err := tx.ExecContext(ctx, `UPDATE `+t.grant+` SET refresh_hash = ?, refresh_expires_at = ?
		WHERE id = ? AND refresh_hash = ? AND `+t.revoked+` = 0`,
		refreshHash(next), now.Add(RefreshTTL).UnixMilli(), grantID, refreshHash(plain))
	if err != nil {
		return "", err
	}
	if n, err := res.RowsAffected(); err != nil {
		return "", err
	} else if n == 0 {
		var revoked int64
		err := tx.QueryRowContext(ctx, `SELECT `+t.revoked+` FROM `+t.grant+` WHERE id = ?`, grantID).Scan(&revoked)
		switch {
		case errors.Is(err, sql.ErrNoRows):
			return "", ErrNotFound
		case err != nil:
			return "", err
		case revoked > 0:
			return "", ErrRevoked
		}
		return "", ErrReused
	}
	if _, err := tx.ExecContext(ctx, `INSERT INTO `+t.used+`(refresh_hash,grant_id,used_at) VALUES(?,?,?)
		ON CONFLICT(refresh_hash) DO NOTHING`, refreshHash(plain), grantID, now.UnixMilli()); err != nil {
		return "", err
	}
	if t.successor {
		if _, err := tx.ExecContext(ctx, `UPDATE device_sign_in_refresh_used SET successor = ? WHERE refresh_hash = ?`, refreshHash(next), refreshHash(plain)); err != nil {
			return "", err
		}
	}
	// A used token older than RefreshTTL would have expired unrotated, so it
	// no longer needs to be recognised.
	if _, err := tx.ExecContext(ctx, `DELETE FROM `+t.used+` WHERE used_at < ?`,
		now.Add(-RefreshTTL).UnixMilli()); err != nil {
		return "", err
	}
	return next, tx.Commit()
}

// GrantByToken resolves the grant an access token was minted for, if any.
func (s *Store) GrantByToken(ctx context.Context, tokenID string) (Grant, error) {
	if tokenID == "" {
		return Grant{}, ErrNotFound
	}
	row := s.db.QueryRowContext(ctx, `SELECT id,client_id,user_id,scope,token_id,access_expires_at,refresh_expires_at,COALESCE(revoked_at,0),created_at
		FROM mcp_oauth_grant WHERE token_id = ?`, tokenID)
	return s.scanGrantWS(ctx, row)
}

// SwapGrantToken records the access token an exchange or a refresh minted,
// replacing previous, and extends the refresh token's expiry (design D6; a
// rotating client's token was already replaced by RotateRefresh). It only
// succeeds while the grant is live and still holds previous: a request that lost a race with another refresh, a
// revocation or the client's deletion gets false and must drop the token it
// minted, so no access token is ever left without a grant pointing to it.
func (s *Store) SwapGrantToken(ctx context.Context, grantID, previous, tokenID string) (bool, error) {
	now := s.now()
	res, err := s.db.ExecContext(ctx, `UPDATE mcp_oauth_grant SET token_id = ?, access_expires_at = ?, refresh_expires_at = ?
		WHERE id = ? AND token_id = ? AND revoked_at = 0`,
		tokenID, now.Add(AccessTTL).UnixMilli(), now.Add(RefreshTTL).UnixMilli(), grantID, previous)
	if err != nil {
		return false, err
	}
	n, err := res.RowsAffected()
	return n == 1, err
}

// RevokeGrant marks a grant revoked and deletes its access token in one
// transaction: deleteToken removes the api_tokens row of that id (when the
// grant holds one) on the same transaction, so a revoked grant never leaves a
// working access token behind.
func (s *Store) RevokeGrant(ctx context.Context, grantID string, deleteToken func(tx *sql.Tx, tokenID string) error) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var tokenID string
	err = tx.QueryRowContext(ctx, `SELECT token_id FROM mcp_oauth_grant WHERE id = ?`, grantID).Scan(&tokenID)
	if errors.Is(err, sql.ErrNoRows) {
		return ErrNotFound
	}
	if err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, `UPDATE mcp_oauth_grant SET revoked_at = ?, token_id = '' WHERE id = ?`,
		s.now().UnixMilli(), grantID); err != nil {
		return err
	}
	if tokenID != "" {
		if err := deleteToken(tx, tokenID); err != nil {
			return err
		}
	}
	return tx.Commit()
}

// GrantByID reads one grant.
func (s *Store) GrantByID(ctx context.Context, id string) (Grant, error) {
	row := s.db.QueryRowContext(ctx, `SELECT id,client_id,user_id,scope,token_id,access_expires_at,refresh_expires_at,COALESCE(revoked_at,0),created_at
		FROM mcp_oauth_grant WHERE id = ?`, id)
	return s.scanGrantWS(ctx, row)
}

// Live reports whether a grant may still be used, and why not when it may not.
func (s *Store) Live(g Grant) error {
	switch {
	case g.Revoked():
		return ErrRevoked
	case g.RefreshExpiresAt < s.now().UnixMilli():
		return ErrExpired
	}
	return nil
}

func scanClient(row interface{ Scan(...any) error }) (Client, error) {
	var c Client
	var redirects string
	var dynamic int
	var lastUsed sql.NullInt64
	if err := row.Scan(&c.ID, &c.Name, &c.secretHash, &redirects, &c.Scope, &dynamic, &c.CreatedBy, &c.CreatedAt, &lastUsed); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return Client{}, ErrNotFound
		}
		return Client{}, err
	}
	c.Dynamic = dynamic != 0
	c.SecretSet = c.secretHash != ""
	if lastUsed.Valid {
		v := lastUsed.Int64
		c.LastUsedAt = &v
	}
	if err := json.Unmarshal([]byte(redirects), &c.RedirectURIs); err != nil {
		return Client{}, err
	}
	return c, nil
}

func scanGrant(row interface{ Scan(...any) error }) (Grant, error) {
	var g Grant
	if err := row.Scan(&g.ID, &g.ClientID, &g.UserID, &g.Scope, &g.TokenID, &g.AccessExpiresAt, &g.RefreshExpiresAt, &g.RevokedAt, &g.CreatedAt); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return Grant{}, ErrNotFound
		}
		return Grant{}, err
	}
	return g, nil
}

// AllowsRedirect reports whether uri is one of the client's registered
// addresses. A stored entry that is a known platform's prefix matches the
// prefix followed by one opaque segment, which is how a connector's
// per-connection suffix is accepted; a loopback redirect matches the same
// host, path and query on any port (RFC 8252 §7.3); every other entry matches
// only itself (mcp-oauth-connector-redirects D2).
func (c Client) AllowsRedirect(uri string) bool {
	if uri == "" {
		return false
	}
	for _, r := range c.RedirectURIs {
		if platformPrefix(r) {
			if strings.HasPrefix(uri, r) && opaqueSegment(uri[len(r):]) {
				return true
			}
			continue
		}
		if IsLoopbackRedirect(r) {
			if loopbackRedirectMatches(r, uri) {
				return true
			}
			continue
		}
		if r == uri {
			return true
		}
	}
	return false
}

// cleanRedirects trims, drops empties and de-duplicates, keeping order.
func cleanRedirects(in []string) []string {
	seen := make(map[string]bool, len(in))
	out := make([]string, 0, len(in))
	for _, r := range in {
		r = strings.TrimSpace(r)
		if r == "" || seen[r] {
			continue
		}
		seen[r] = true
		out = append(out, r)
	}
	return out
}

func boolInt(b bool) int {
	if b {
		return 1
	}
	return 0
}

// limitedRefreshPrefix starts the refresh token of a grant limited to
// workspaces (token-workspaces D5).
const limitedRefreshPrefix = "otwr_"

// refreshHash is the stored hash of a refresh token: a limited grant's is
// derived differently, so a binary from before the limit, which would mint an
// unlimited access token, finds no grant to refresh.
func refreshHash(plain string) string {
	if strings.HasPrefix(plain, limitedRefreshPrefix) {
		return HashSecret("token-workspaces\x00" + plain)
	}
	return HashSecret(plain)
}

// scanGrantWS is scanGrant with the grant's workspaces.
func (s *Store) scanGrantWS(ctx context.Context, row interface{ Scan(...any) error }) (Grant, error) {
	g, err := scanGrant(row)
	if err != nil {
		return g, err
	}
	return s.withWorkspaces(ctx, g)
}

// withWorkspaces reads a grant's workspaces; none leaves Workspaces nil.
func (s *Store) withWorkspaces(ctx context.Context, g Grant) (Grant, error) {
	ws, err := s.idList(ctx, `SELECT workspace_id FROM mcp_oauth_grant_workspaces WHERE grant_id = ? ORDER BY rowid`, g.ID)
	if err != nil {
		return g, err
	}
	if len(ws) > 0 {
		g.Workspaces = ws
	}
	return g, nil
}

// idList runs a query returning one id column.
func (s *Store) idList(ctx context.Context, query string, args ...any) ([]string, error) {
	return store.AppendRows(ctx, s.db, nil, store.ScanString, query, args...)
}
