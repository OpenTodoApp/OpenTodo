// Package auth owns users, browser sessions and API tokens.
package auth

import (
	"context"
	"crypto/sha256"
	"crypto/subtle"
	"database/sql"
	"encoding/hex"
	"errors"
	"io"
	"log/slog"
	"net/mail"
	"os"
	"slices"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/audit"
	"github.com/OpenTodoApp/opentodo/internal/ids"
	"github.com/OpenTodoApp/opentodo/internal/store"
	"github.com/OpenTodoApp/opentodo/internal/textutil"
	"github.com/OpenTodoApp/opentodo/internal/webauthn"
)

// User is the public view of an account.
type User struct {
	ID        string `json:"id"`
	Email     string `json:"email"`
	Name      string `json:"name"`
	Role      string `json:"role"`
	CreatedAt int64  `json:"createdAt"`
}

// Token is the public view of an API token (never includes the secret).
type Token struct {
	ID         string `json:"id"`
	Name       string `json:"name"`
	Scope      string `json:"scope"`
	CreatedAt  int64  `json:"createdAt"`
	LastUsedAt *int64 `json:"lastUsedAt"`
	// ExpiresAt is set on a token that stops working at that time (mcp-oauth).
	ExpiresAt *int64 `json:"expiresAt,omitempty"`
	// Workspaces limits the token to these workspaces (token-workspaces); absent
	// means every workspace.
	Workspaces []string `json:"workspaces,omitempty"`
}

// Token scopes (OpenSpec changes `mcp-server` D2 and `mcp-write-tools` D2). A
// `read` token is refused on every route that writes; tokens created before
// scopes existed have no scope row and keep full access. An `agent` token is
// refused on every REST write like `read` and is the only scope that may call
// MCP write tools (behind the owner's and the user's switches). It is stored
// as a `read` scope row plus a marker row in api_token_agent, so a binary that
// does not know the marker treats it as read-only (downgrades fail safe).
//
// An `admin` token (OpenSpec change `route-authorization-policy`) can do
// everything a `full` token can and is the only scope accepted on the
// credential and administration routes (second factor, passkeys, tokens, app
// passwords, user administration, single sign-on, encryption key records and
// settings that hold secrets). It is stored like an agent token: a `read` row
// plus a marker row in api_token_admin.
//
// An `app` token (OpenSpec change app-sign-in) is an
// access token of the OpenTodo app, minted only by the app sign-in exchange. It
// is accepted wherever a `full` token is and refused like one on the
// credential and administration routes. It is stored as a `full` row plus a
// marker row in api_token_app, so a downgraded binary reads it as `full`.
const (
	ScopeFull  = "full"
	ScopeRead  = "read"
	ScopeAgent = "agent"
	ScopeAdmin = "admin"
	ScopeApp   = "app"
)

// ValidScope reports whether scope can be given to a new token by a person.
// The `app` scope is not: only the app sign-in exchange mints it
// (CreateAppToken).
func ValidScope(scope string) bool {
	return scope == ScopeFull || scope == ScopeRead || scope == ScopeAgent || scope == ScopeAdmin
}

// FullAccess reports whether a token scope may use every regular route that
// writes: `full`, `admin` and `app`.
func FullAccess(scope string) bool {
	return scope == ScopeFull || scope == ScopeAdmin || scope == ScopeApp
}

// ErrInvalidScope is returned by CreateTokenScoped for an unknown scope.
var ErrInvalidScope = errors.New("scope must be full, read, agent or admin")

// TokenInfo identifies the API token a request was authenticated with.
type TokenInfo struct {
	ID    string
	Name  string
	Scope string
	// Workspaces are the only workspaces the token may reach (OpenSpec change
	// token-workspaces); nil means every workspace, an empty list none.
	Workspaces []string
}

// scopeExpr reads a token's effective scope from api_tokens t, api_token_scopes
// sc, api_token_agent ag, api_token_admin ad and api_token_app ap (joined by
// scopeJoins): a missing scope row is full, a read row with the agent marker is
// agent, one with the admin marker is admin, and a full row with the app marker
// is app.
const scopeExpr = `CASE WHEN ap.token_id IS NOT NULL AND sc.scope = 'full' THEN 'app' WHEN ad.token_id IS NOT NULL AND sc.scope = 'read' THEN 'admin' WHEN ag.token_id IS NOT NULL AND sc.scope = 'read' THEN 'agent' ELSE COALESCE(sc.scope,'full') END`

// scopeJoins are the side tables scopeExpr reads.
const scopeJoins = ` LEFT JOIN api_token_scopes sc ON sc.token_id = t.id LEFT JOIN api_token_agent ag ON ag.token_id = t.id LEFT JOIN api_token_admin ad ON ad.token_id = t.id LEFT JOIN api_token_app ap ON ap.token_id = t.id `

var (
	ErrInvalidCredentials = errors.New("invalid email or password")
	ErrEmailTaken         = errors.New("an account with this email already exists")
	ErrSignupClosed       = errors.New("sign-up is disabled on this server")
	// ErrSetupTokenInvalid refuses the first registration when a setup token is
	// configured and the request lacks it or carries another (owner-bootstrap).
	ErrSetupTokenInvalid = errors.New("the setup token is missing or wrong")
	ErrInvalidEmail      = errors.New("invalid email address")
	ErrNotFound          = errors.New("not found")
)

// Service implements account operations on top of the database.
type Service struct {
	db          *sql.DB
	sessionTTL  time.Duration
	allowSignup bool
	audit       *audit.Recorder

	// afterTokenInsert, when set by tests, runs inside CreateToken's transaction
	// right after the token row is written; an error aborts the transaction.
	afterTokenInsert func() error

	// rp and challenges are set by ConfigurePasskeys (see passkeys.go); nil
	// means passkeys are unavailable on this server.
	rp         *webauthn.RelyingParty
	challenges *webauthn.Challenges

	// mfaChallenges holds the second sign-in step's challenges (mfa.go); clock
	// is the time source of the second-factor code, replaceable by tests.
	mfaChallenges *loginChallenges
	clock         func() time.Time

	// beforeDelete removes an account's synced data inside DeleteUser's
	// transaction (users.go); nil leaves ops and fields alone.
	beforeDelete AccountDataHook
	// ssoOnly reports SSO-only mode (oidc.go); nil means never.
	ssoOnly func(ctx context.Context) bool
	// setupToken, when non-empty, must accompany the first registration
	// (OPENTODO_SETUP_TOKEN, OpenSpec change owner-bootstrap).
	setupToken string
	// setupTokenFile, when non-empty, names a file holding the setup token,
	// read at each first registration (OPENTODO_SETUP_TOKEN_FILE, companion-setup).
	setupTokenFile string
	// setupCode is the one-time code a first registration from a public address
	// must carry when no setup token is configured (setupcode.go).
	setupCode setupCode
	// setupCodeOn: OPENTODO_SETUP_CODE is not off (auth-hardening D6, setup-code-by-default).
	setupCodeOn bool
	// setupHostCheck: no OPENTODO_BASE_URL, so a first registration addressed
	// to a domain name needs the setup code (host-check-without-base-url).
	setupHostCheck bool
	// maxMembers caps active accounts on a hosted tenant (limits.go); 0: none.
	maxMembers int
}

// NewService wires a Service. It owns the audit recorder for the same database,
// so every state change it makes is recorded in the same transaction.
func NewService(db *sql.DB, sessionTTL time.Duration, allowSignup bool) *Service {
	return &Service{db: db, sessionTTL: sessionTTL, allowSignup: allowSignup, audit: audit.New(db, nil),
		mfaChallenges: newLoginChallenges(), clock: time.Now}
}

// SetSetupToken configures the token the first registration must carry; empty
// disables the requirement.
func (s *Service) SetSetupToken(token string) { s.setupToken = token }

// SetSetupTokenFile names a file the setup token is read from when it is needed,
// so a companion may write it after the server started (companion-setup D1).
func (s *Service) SetSetupTokenFile(path string) { s.setupTokenFile = path }

// unusableToken stands for a token file that holds something too short: a
// token is required and nothing matches it.
const unusableToken = "\x00unusable"

// minFileToken is the shortest token a file may hold (config.MinSetupTokenLen).
const minFileToken = 16

// currentSetupToken is the configured token, or the token file's content now;
// empty when neither holds one.
func (s *Service) currentSetupToken() string {
	if s.setupToken != "" || s.setupTokenFile == "" {
		return s.setupToken
	}
	f, err := os.Open(s.setupTokenFile)
	if err != nil {
		return ""
	}
	defer func() { _ = f.Close() }()
	raw, err := io.ReadAll(io.LimitReader(f, 1024))
	if err != nil {
		return unusableToken
	}
	token := strings.TrimSpace(string(raw))
	if token != "" && len(token) < minFileToken {
		slog.Warn("the setup token file holds fewer than 16 characters; it is refused", "file", s.setupTokenFile)
		return unusableToken
	}
	return token
}

// SetupTokenRequired reports whether a setup token is configured. It matters only
// while no account exists.
func (s *Service) SetupTokenRequired() bool { return s.currentSetupToken() != "" }

// setupTokenMatches compares in constant time; hashing first hides the length.
func (s *Service) setupTokenMatches(given string) bool {
	token := s.currentSetupToken()
	if token == unusableToken {
		return false
	}
	want := sha256.Sum256([]byte(token))
	got := sha256.Sum256([]byte(given))
	return subtle.ConstantTimeCompare(want[:], got[:]) == 1
}

// SetClock replaces the time source of second-factor checks and session
// freshness (tests only).
func (s *Service) SetClock(now func() time.Time) { s.clock = now }

// Audit returns the recorder used by the service, for the HTTP layer's
// observations (sign-in, sign-out, export), the audit routes and the pruner.
func (s *Service) Audit() *audit.Recorder { return s.audit }

// IsOwner reports whether u holds the owner role (audit log access, settings).
func (s *Service) IsOwner(u *User) bool { return u != nil && u.Role == "owner" }

// UserCount returns how many accounts exist.
func (s *Service) UserCount(ctx context.Context) (int, error) {
	var n int
	err := s.db.QueryRowContext(ctx, "SELECT COUNT(*) FROM users").Scan(&n)
	return n, err
}

// SignupAllowed reports whether a new account may be created right now.
// The very first account is always allowed; it becomes the owner.
func (s *Service) SignupAllowed(ctx context.Context) (bool, error) {
	n, err := s.UserCount(ctx)
	if err != nil {
		return false, err
	}
	return n == 0 || s.allowSignup, nil
}

// Register creates an account. The first account gets the owner role. After
// that, a non-empty invitation secret admits one member even while sign-up is
// closed; the invitation is consumed in the same transaction so it can create at
// most one account. Without an invitation the open sign-up policy applies.
func (s *Service) Register(ctx context.Context, email, name, password, invitation string) (*User, error) {
	return s.RegisterWithSetupToken(ctx, email, name, password, invitation, "")
}

// RegisterWithSetupToken is Register with the setup token a first registration
// must carry when one is configured. After the first account it is ignored.
func (s *Service) RegisterWithSetupToken(ctx context.Context, email, name, password, invitation, setupToken string) (*User, error) {
	return s.RegisterFrom(ctx, email, name, password, invitation, setupToken, SetupFrom{Local: true})
}

// RegisterFrom is RegisterWithSetupToken for a client described by from.
// Without a setup token, a first registration that SetupCodeNeeded says needs
// the setup code must carry it instead.
func (s *Service) RegisterFrom(ctx context.Context, email, name, password, invitation, setupToken string, from SetupFrom) (*User, error) {
	email = normalizeEmail(email)
	if _, err := mail.ParseAddress(email); err != nil || email == "" {
		return nil, ErrInvalidEmail
	}
	if err := CheckPasswordPolicy(password); err != nil {
		return nil, err
	}
	invitation = strings.TrimSpace(invitation)
	// Refuse what the policy refuses before paying for a hash (SEC-5). The
	// write transaction checks again, so a change in between is still caught.
	if err := s.readTx(ctx, func(tx *sql.Tx) error {
		_, _, _, err := s.admitRegistration(ctx, tx, email, invitation, setupToken, from, s.clock().UnixMilli())
		return err
	}); err != nil {
		return nil, err
	}
	hash, err := HashPassword(password)
	if err != nil {
		return nil, err
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	now := s.clock().UnixMilli()
	n, role, invitationID, err := s.admitRegistration(ctx, tx, email, invitation, setupToken, from, now)
	if err != nil {
		return nil, err
	}
	u := &User{ID: ids.New(), Email: email, Name: strings.TrimSpace(name), Role: role, CreatedAt: now}
	if err := insertUser(ctx, tx, u, hash, true); err != nil {
		if strings.Contains(err.Error(), "UNIQUE") {
			return nil, ErrEmailTaken
		}
		return nil, err
	}
	if n > 0 && invitation != "" {
		// Spent in the same transaction: either both the account and the acceptance
		// commit, or neither does.
		if err := s.markInvitationAccepted(ctx, tx, invitation, u.ID, now); err != nil {
			return nil, err
		}
		if err := s.audit.RecordTx(ctx, tx, audit.InvitationAccepted(u.ID, u.Email, invitationID)); err != nil {
			return nil, err
		}
	}
	if err := tx.Commit(); err != nil {
		return nil, err
	}
	if n == 0 {
		// The owner exists: the setup code has done its job.
		s.setupCode.discard()
	}
	return u, nil
}

// admitRegistration applies the registration policy inside tx and returns the
// number of existing accounts, the new account's role and the invitation id.
// The first account needs the setup token when one is configured and becomes
// the owner; after that an invitation admits one member even while sign-up is
// closed, and otherwise the open sign-up policy and the member limit apply.
func (s *Service) admitRegistration(ctx context.Context, tx *sql.Tx, email, invitation, setupToken string, from SetupFrom, now int64) (int, string, string, error) {
	var n int
	if err := tx.QueryRowContext(ctx, "SELECT COUNT(*) FROM users").Scan(&n); err != nil {
		return 0, "", "", err
	}
	role, invitationID := "member", ""
	switch {
	case n == 0:
		if s.currentSetupToken() != "" && !s.setupTokenMatches(strings.TrimSpace(setupToken)) {
			return 0, "", "", ErrSetupTokenInvalid
		}
		// Without a setup token, a first registration from a public address, or
		// addressed to an unverified host name, must carry the setup code the
		// server printed in its log (SEC-9, host-check-without-base-url).
		if s.SetupCodeNeeded(from) && !s.setupCode.matches(setupToken) {
			if from.UnverifiedHost && s.SetupCodeOnlyForHosts() {
				return 0, "", "", ErrSetupHostUnverified
			}
			return 0, "", "", ErrSetupCodeInvalid
		}
		return 0, "owner", "", nil
	case invitation != "":
		// Validate before inserting so a bad link is reported ahead of email_taken,
		// and the invitation stays pending whenever the account is not created.
		r, id, err := s.checkInvitation(ctx, tx, invitation, email, now)
		if err != nil {
			return 0, "", "", err
		}
		role, invitationID = r, id
	case !s.allowSignup:
		return 0, "", "", ErrSignupClosed
	}
	if err := s.checkMemberLimit(ctx, tx); err != nil {
		return 0, "", "", err
	}
	return n, role, invitationID, nil
}

// readTx runs fn in a transaction that is always rolled back: the policy checks
// made before an expensive step such as hashing a password.
func (s *Service) readTx(ctx context.Context, fn func(tx *sql.Tx) error) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	return fn(tx)
}

// LoginFailure is the error Authenticate returns for refused credentials. It
// matches ErrInvalidCredentials with errors.Is, so the HTTP response never
// reveals which case applied, while the audit log can record the account and
// reason. The submitted password is never part of it.
type LoginFailure struct {
	UserID string // empty when no account has the email
	Email  string // the account's email; empty when no account has the email
	Reason string // audit.ReasonUnknownAccount or audit.ReasonWrongPassword
}

// DeactivatedLogin is the error Authenticate returns for the correct password
// of a deactivated account. It matches ErrAccountDeactivated with errors.Is and
// carries the account for the audit log.
type DeactivatedLogin struct {
	UserID string
	Email  string
}

func (d *DeactivatedLogin) Error() string        { return ErrAccountDeactivated.Error() }
func (d *DeactivatedLogin) Is(target error) bool { return target == ErrAccountDeactivated }

func (f *LoginFailure) Error() string        { return ErrInvalidCredentials.Error() }
func (f *LoginFailure) Is(target error) bool { return target == ErrInvalidCredentials }

// Authenticate checks credentials and returns the user. Refused credentials
// return a *LoginFailure. Deactivation is checked only after the password
// matched (user-management D3), so it is revealed only to someone who knows the
// password: then the error is a *DeactivatedLogin.
func (s *Service) Authenticate(ctx context.Context, email, password string) (*User, error) {
	email = normalizeEmail(email)
	var u User
	var hash string
	err := s.db.QueryRowContext(ctx, "SELECT id,email,name,role,created_at,password_hash FROM users WHERE email = ?", email).
		Scan(&u.ID, &u.Email, &u.Name, &u.Role, &u.CreatedAt, &hash)
	if errors.Is(err, sql.ErrNoRows) {
		// Burn comparable time so timing does not reveal whether the account
		// exists (VerifyPassword checks the dummy hash for an empty one).
		if _, err := VerifyPassword("", password); err != nil {
			return nil, err
		}
		return nil, &LoginFailure{Reason: audit.ReasonUnknownAccount}
	}
	if err != nil {
		return nil, err
	}
	if ok, err := VerifyPassword(hash, password); err != nil {
		return nil, err
	} else if !ok {
		return nil, &LoginFailure{UserID: u.ID, Email: u.Email, Reason: audit.ReasonWrongPassword}
	}
	if off, err := s.isDeactivated(ctx, s.db, u.ID); err != nil {
		return nil, err
	} else if off {
		return nil, &DeactivatedLogin{UserID: u.ID, Email: u.Email}
	}
	return &u, nil
}

// CreateSession issues a browser session and returns the opaque cookie value.
// The session counts as freshly authenticated; see CreateSessionMFA.
func (s *Service) CreateSession(ctx context.Context, userID, userAgent string) (string, time.Time, error) {
	return s.CreateSessionMFA(ctx, userID, userAgent, false)
}

// UserBySession resolves a cookie value to a user, or ErrNotFound.
func (s *Service) UserBySession(ctx context.Context, secret string) (*User, error) {
	var u User
	err := s.db.QueryRowContext(ctx, `SELECT u.id,u.email,u.name,u.role,u.created_at FROM sessions s
		JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?
		AND u.id NOT IN (SELECT user_id FROM user_status WHERE deactivated_at IS NOT NULL)`,
		hashToken(secret), s.clock().UnixMilli()).Scan(&u.ID, &u.Email, &u.Name, &u.Role, &u.CreatedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	}
	return &u, err
}

// SessionHash returns the stored identifier of the session behind a cookie
// value, so other tables (push subscriptions) can reference the session and be
// removed with it when it is revoked.
func SessionHash(secret string) string { return hashToken(secret) }

// UserByEmail looks an account up by its exact email (case-insensitive), or
// returns ErrNotFound. Used to add project members; there is no listing route.
func (s *Service) UserByEmail(ctx context.Context, email string) (*User, error) {
	var u User
	err := s.db.QueryRowContext(ctx, `SELECT id,email,name,role,created_at FROM users WHERE email = ?`,
		strings.TrimSpace(email)).Scan(&u.ID, &u.Email, &u.Name, &u.Role, &u.CreatedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	}
	return &u, err
}

// InviteeByEmail is UserByEmail for adding someone by email to a project or
// workspace: an account that single sign-on created from an address nobody
// confirmed (email_assumed) is ErrNotFound until the address is confirmed, so
// the addition becomes a placeholder invitation it never sees
// (sso-missing-email-verified).
func (s *Service) InviteeByEmail(ctx context.Context, email string) (*User, error) {
	var u User
	err := s.db.QueryRowContext(ctx, `SELECT id,email,name,role,created_at FROM users
		WHERE email = ? AND NOT (email_assumed = 1 AND email_verified_at IS NULL)`,
		strings.TrimSpace(email)).Scan(&u.ID, &u.Email, &u.Name, &u.Role, &u.CreatedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	}
	return &u, err
}

// Unconfirmed reports whether userID, or the account with address, was created
// by single sign-on from an address nobody confirmed (email_assumed, address not
// yet confirmed): no mail goes there but a confirmation (mail.RecipientChecker,
// sso-missing-email-verified).
func (s *Service) Unconfirmed(ctx context.Context, userID, address string) (bool, error) {
	var n int
	err := s.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM users WHERE email_assumed = 1 AND email_verified_at IS NULL
		AND (id = ? OR email = ?)`, userID, normalizeEmail(address)).Scan(&n)
	return n > 0, err
}

// CreateAccount creates a local account with the given role ("member" or
// "owner") without consulting the sign-up policy or an invitation. It exists
// for server-side provisioning (OpenSpec change `demo-mode`: the demo accounts
// and the hidden owner) and is never reachable from a route. An "owner" is
// refused when an account already exists, so there is still exactly one owner.
func (s *Service) CreateAccount(ctx context.Context, email, name, password, role string) (*User, error) {
	email = normalizeEmail(email)
	if _, err := mail.ParseAddress(email); err != nil || email == "" {
		return nil, ErrInvalidEmail
	}
	if role != "member" && role != "owner" {
		return nil, errors.New("role must be member or owner")
	}
	if err := CheckPasswordPolicy(password); err != nil {
		return nil, err
	}
	hash, err := HashPassword(password)
	if err != nil {
		return nil, err
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	if role == "owner" {
		var n int
		if err := tx.QueryRowContext(ctx, "SELECT COUNT(*) FROM users").Scan(&n); err != nil {
			return nil, err
		}
		if n > 0 {
			return nil, errors.New("an owner can only be created on an empty server")
		}
	}
	u := &User{ID: ids.New(), Email: email, Name: strings.TrimSpace(name), Role: role, CreatedAt: s.clock().UnixMilli()}
	if err := insertUser(ctx, tx, u, hash, true); err != nil {
		if strings.Contains(err.Error(), "UNIQUE") {
			return nil, ErrEmailTaken
		}
		return nil, err
	}
	return u, tx.Commit()
}

// CreatePasswordlessAccount creates a member account with no password: the
// stored hash is empty, so password sign-in can never succeed (an empty hash
// never verifies, as for accounts provisioned by single sign-on). It exists for
// demo sandboxes (OpenSpec change `demo-sandboxes`, design D1): the visitor's
// account is reachable only through the session issued when it is created, and
// the demo collaborator gets no session at all. Never reachable from a route.
func (s *Service) CreatePasswordlessAccount(ctx context.Context, email, name string) (*User, error) {
	email = normalizeEmail(email)
	if _, err := mail.ParseAddress(email); err != nil || email == "" {
		return nil, ErrInvalidEmail
	}
	u := &User{ID: ids.New(), Email: email, Name: strings.TrimSpace(name), Role: "member", CreatedAt: s.clock().UnixMilli()}
	if err := insertUser(ctx, s.db, u, "", false); err != nil {
		if strings.Contains(err.Error(), "UNIQUE") {
			return nil, ErrEmailTaken
		}
		return nil, err
	}
	return u, nil
}

// DeleteSession revokes a session.
func (s *Service) DeleteSession(ctx context.Context, secret string) error {
	_, err := s.db.ExecContext(ctx, "DELETE FROM sessions WHERE token_hash = ?", hashToken(secret))
	return err
}

// CreateToken issues a full-access API token; see CreateTokenScoped.
func (s *Service) CreateToken(ctx context.Context, userID, name string) (*Token, string, error) {
	return s.CreateTokenScoped(ctx, userID, name, ScopeFull)
}

// CreateTokenScoped issues an API token with the given scope ("" means full).
// The plaintext is returned exactly once. The token row, its scope and its
// token.created audit event are written in one transaction.
func (s *Service) CreateTokenScoped(ctx context.Context, userID, name, scope string) (*Token, string, error) {
	return s.createToken(ctx, userID, name, scope, time.Time{})
}

// CreateTokenExpiring issues a scoped API token that stops resolving at
// expiresAt (OpenSpec change `mcp-oauth` D6: the access tokens an OAuth
// exchange mints). The person's tokens that have already expired are removed
// in the same transaction, so they do not pile up in the token list.
func (s *Service) CreateTokenExpiring(ctx context.Context, userID, name, scope string, expiresAt time.Time) (*Token, string, error) {
	if expiresAt.IsZero() {
		return nil, "", errors.New("auth: an expiring token needs an expiry")
	}
	return s.createToken(ctx, userID, name, scope, expiresAt)
}

// CreateTokenIn issues a scoped API token that reaches only the given
// workspaces (OpenSpec change token-workspaces, D1): at least one, at most
// MaxTokenWorkspaces; the caller checks that the person belongs to each. The
// secret starts with otw_ and is stored under restrictedHash, so a binary that
// does not know the restriction cannot resolve it.
func (s *Service) CreateTokenIn(ctx context.Context, userID, name, scope string, workspaces []string) (*Token, string, error) {
	if len(workspaces) == 0 || len(workspaces) > MaxTokenWorkspaces {
		return nil, "", ErrInvalidWorkspaces
	}
	return s.createTokenWith(ctx, userID, name, scope, time.Time{}, workspaces)
}

// CreateTokenExpiringIn is CreateTokenExpiring limited to workspaces (an
// access token of an OAuth grant limited on its consent page, D5).
func (s *Service) CreateTokenExpiringIn(ctx context.Context, userID, name, scope string, expiresAt time.Time, workspaces []string) (*Token, string, error) {
	if expiresAt.IsZero() {
		return nil, "", errors.New("auth: an expiring token needs an expiry")
	}
	if len(workspaces) == 0 || len(workspaces) > MaxTokenWorkspaces {
		return nil, "", ErrInvalidWorkspaces
	}
	return s.createTokenWith(ctx, userID, name, scope, expiresAt, workspaces)
}

// MaxTokenWorkspaces bounds the workspaces of one token.
const MaxTokenWorkspaces = 50

// ErrInvalidWorkspaces refuses a restriction without workspaces or with too many.
var ErrInvalidWorkspaces = errors.New("a token is limited to between 1 and 50 workspaces")

// restrictedPrefix starts the secret of a token limited to workspaces.
const restrictedPrefix = "otw_"

// tokenHash is the stored hash of a token's secret: a restricted token's is
// derived differently (token-workspaces D1), so an older binary that hashes the
// secret as it is finds no token.
func tokenHash(plain string) string {
	if strings.HasPrefix(plain, restrictedPrefix) {
		return hashToken("token-workspaces\x00" + plain)
	}
	return hashToken(plain)
}

// createToken writes a token, its scope rows and its audit event in one
// transaction; a non-zero expiresAt adds the expiry row.
func (s *Service) createToken(ctx context.Context, userID, name, scope string, expiresAt time.Time) (*Token, string, error) {
	return s.createTokenWith(ctx, userID, name, scope, expiresAt, nil)
}

// createTokenWith is createToken, limited to workspaces when they are given.
func (s *Service) createTokenWith(ctx context.Context, userID, name, scope string, expiresAt time.Time, workspaces []string) (*Token, string, error) {
	if scope == "" {
		scope = ScopeFull
	}
	if !ValidScope(scope) && (scope != ScopeApp || expiresAt.IsZero()) {
		return nil, "", ErrInvalidScope
	}
	name = strings.TrimSpace(name)
	if name == "" {
		name = "API token"
	}
	plain := "ot_" + ids.Secret(32)
	if workspaces != nil {
		plain = restrictedPrefix + ids.Secret(32)
	}
	t := &Token{ID: ids.New(), Name: textutil.Truncate(name, 100), Scope: scope, CreatedAt: s.clock().UnixMilli()}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, "", err
	}
	defer tx.Rollback()
	if _, err := tx.ExecContext(ctx, "INSERT INTO api_tokens(id,user_id,name,token_hash,created_at) VALUES(?,?,?,?,?)",
		t.ID, userID, t.Name, tokenHash(plain), t.CreatedAt); err != nil {
		return nil, "", err
	}
	for _, ws := range workspaces {
		if _, err := tx.ExecContext(ctx, "INSERT OR IGNORE INTO api_token_workspaces(token_id,workspace_id) VALUES(?,?)", t.ID, ws); err != nil {
			return nil, "", err
		}
	}
	if workspaces != nil {
		t.Workspaces = slices.Clone(workspaces)
	}
	stored := scope
	if scope == ScopeAgent || scope == ScopeAdmin {
		stored = ScopeRead // plus the marker below: read-only to older binaries
	}
	if scope == ScopeApp {
		stored = ScopeFull // plus the marker below: full to older binaries
	}
	if _, err := tx.ExecContext(ctx, "INSERT INTO api_token_scopes(token_id,scope) VALUES(?,?)", t.ID, stored); err != nil {
		return nil, "", err
	}
	if scope == ScopeAgent {
		if _, err := tx.ExecContext(ctx, "INSERT INTO api_token_agent(token_id) VALUES(?)", t.ID); err != nil {
			return nil, "", err
		}
	}
	if scope == ScopeAdmin {
		if _, err := tx.ExecContext(ctx, "INSERT INTO api_token_admin(token_id) VALUES(?)", t.ID); err != nil {
			return nil, "", err
		}
	}
	if scope == ScopeApp {
		if _, err := tx.ExecContext(ctx, "INSERT INTO api_token_app(token_id) VALUES(?)", t.ID); err != nil {
			return nil, "", err
		}
	}
	if !expiresAt.IsZero() {
		if _, err := tx.ExecContext(ctx, "DELETE FROM api_tokens WHERE user_id = ? AND id IN (SELECT token_id FROM api_token_expiry WHERE expires_at <= ?)",
			userID, t.CreatedAt); err != nil {
			return nil, "", err
		}
		at := expiresAt.UnixMilli()
		if _, err := tx.ExecContext(ctx, "INSERT INTO api_token_expiry(token_id,expires_at) VALUES(?,?)", t.ID, at); err != nil {
			return nil, "", err
		}
		t.ExpiresAt = &at
	}
	if s.afterTokenInsert != nil {
		if err := s.afterTokenInsert(); err != nil {
			return nil, "", err
		}
	}
	if err := s.audit.RecordTx(ctx, tx, audit.TokenCreatedScoped(userID, t.ID, t.Name, scope)); err != nil {
		return nil, "", err
	}
	if err := tx.Commit(); err != nil {
		return nil, "", err
	}
	return t, plain, nil
}

// UserByToken resolves an API token to its user, or ErrNotFound.
func (s *Service) UserByToken(ctx context.Context, plain string) (*User, error) {
	u, _, err := s.UserByTokenScope(ctx, plain)
	return u, err
}

// UserByTokenScope resolves an API token to its user and scope, or ErrNotFound.
// Tokens of deactivated accounts never resolve.
func (s *Service) UserByTokenScope(ctx context.Context, plain string) (*User, string, error) {
	u, info, err := s.UserByTokenInfo(ctx, plain)
	return u, info.Scope, err
}

// UserByTokenInfo resolves an API token to its user and the token's id, name
// and scope, or ErrNotFound. Tokens of deactivated accounts and tokens past
// their expiry never resolve.
func (s *Service) UserByTokenInfo(ctx context.Context, plain string) (*User, TokenInfo, error) {
	var u User
	var info TokenInfo
	var lastUsed sql.NullInt64
	err := s.db.QueryRowContext(ctx, `SELECT t.id,t.name,`+scopeExpr+`,t.last_used_at,u.id,u.email,u.name,u.role,u.created_at FROM api_tokens t
		JOIN users u ON u.id = t.user_id`+scopeJoins+`WHERE t.token_hash = ?
		AND u.id NOT IN (SELECT user_id FROM user_status WHERE deactivated_at IS NOT NULL)
		AND NOT EXISTS (SELECT 1 FROM api_token_expiry e WHERE e.token_id = t.id AND e.expires_at <= ?)`, tokenHash(plain), s.clock().UnixMilli()).
		Scan(&info.ID, &info.Name, &info.Scope, &lastUsed, &u.ID, &u.Email, &u.Name, &u.Role, &u.CreatedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, TokenInfo{}, ErrNotFound
	}
	if err != nil {
		return nil, TokenInfo{}, err
	}
	if strings.HasPrefix(plain, restrictedPrefix) {
		// Restricted, also when every row is gone: none rather than all (D1).
		if info.Workspaces, err = s.tokenWorkspaces(ctx, info.ID); err != nil {
			return nil, TokenInfo{}, err
		}
	}
	if now := s.clock().UnixMilli(); lastUseStale(lastUsed, now) {
		_, _ = s.db.ExecContext(ctx, "UPDATE api_tokens SET last_used_at = ? WHERE id = ?", now, info.ID)
	}
	return &u, info, nil
}

// tokenWorkspaces lists a token's workspaces, never nil.
func (s *Service) tokenWorkspaces(ctx context.Context, tokenID string) ([]string, error) {
	return store.AppendRows(ctx, s.db, []string{}, store.ScanString, "SELECT workspace_id FROM api_token_workspaces WHERE token_id = ? ORDER BY rowid", tokenID)
}

// LastUseInterval is how often a token's or app password's last-use time is
// written at most (SEC-7): every request reads it, but one write a minute is
// precise enough for the settings lists and spares the single database
// connection a write per request.
const LastUseInterval = time.Minute

// lastUseStale reports whether a stored last-use time should be refreshed.
func lastUseStale(last sql.NullInt64, now int64) bool {
	return !last.Valid || now-last.Int64 >= LastUseInterval.Milliseconds()
}

// TokenName returns the name of a token owned by userID, or "" when the token
// no longer exists or belongs to someone else (history labels, mcp-write-tools D6).
func (s *Service) TokenName(ctx context.Context, userID, tokenID string) (string, error) {
	var name string
	err := s.db.QueryRowContext(ctx, "SELECT name FROM api_tokens WHERE id = ? AND user_id = ?", tokenID, userID).Scan(&name)
	if errors.Is(err, sql.ErrNoRows) {
		return "", nil
	}
	return name, err
}

// ListTokens returns a user's tokens with their scopes, leaving out the ones
// that have expired and the access tokens of the app and of signed-in devices,
// which the sessions list shows as signed-in apps instead.
func (s *Service) ListTokens(ctx context.Context, userID string) ([]Token, error) {
	out, err := store.AppendRows(ctx, s.db, []Token{}, func(row store.Scanner) (Token, error) {
		var t Token
		err := row.Scan(&t.ID, &t.Name, &t.Scope, &t.CreatedAt, &t.LastUsedAt, &t.ExpiresAt)
		return t, err
	}, `SELECT t.id,t.name,`+scopeExpr+`,t.created_at,t.last_used_at,e.expires_at FROM api_tokens t`+scopeJoins+`
		LEFT JOIN api_token_expiry e ON e.token_id = t.id
		WHERE t.user_id = ? AND ap.token_id IS NULL AND t.id NOT IN (SELECT token_id FROM device_sign_in_grant)
		AND (e.expires_at IS NULL OR e.expires_at > ?) ORDER BY t.created_at DESC`, userID, s.clock().UnixMilli())
	if err != nil {
		return nil, err
	}
	for i := range out {
		ws, err := s.tokenWorkspaces(ctx, out[i].ID)
		if err != nil {
			return nil, err
		}
		if len(ws) > 0 {
			out[i].Workspaces = ws
		}
	}
	return out, nil
}

// DeleteToken revokes a token owned by the user, recording token.revoked in the
// same transaction.
func (s *Service) DeleteToken(ctx context.Context, userID, tokenID string) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if err := s.deleteTokenTx(ctx, tx, userID, tokenID); err != nil {
		return err
	}
	return tx.Commit()
}

// DeleteTokenTx deletes userID's token on the caller's transaction, for a
// change that must end the token in the same commit (revoking an OAuth grant).
// A token that is already gone is not an error.
func (s *Service) DeleteTokenTx(ctx context.Context, tx *sql.Tx, userID, tokenID string) error {
	if err := s.deleteTokenTx(ctx, tx, userID, tokenID); err != nil && !errors.Is(err, ErrNotFound) {
		return err
	}
	return nil
}

func (s *Service) deleteTokenTx(ctx context.Context, tx *sql.Tx, userID, tokenID string) error {
	var name string
	err := tx.QueryRowContext(ctx, "SELECT name FROM api_tokens WHERE id = ? AND user_id = ?", tokenID, userID).Scan(&name)
	if errors.Is(err, sql.ErrNoRows) {
		return ErrNotFound
	}
	if err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, "DELETE FROM api_tokens WHERE id = ? AND user_id = ?", tokenID, userID); err != nil {
		return err
	}
	return s.audit.RecordTx(ctx, tx, audit.TokenRevoked(userID, tokenID, name))
}

func hashToken(secret string) string {
	sum := sha256.Sum256([]byte(secret))
	return hex.EncodeToString(sum[:])
}

func normalizeEmail(e string) string { return strings.ToLower(strings.TrimSpace(e)) }
