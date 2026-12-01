package auth

import (
	"context"
	"database/sql"
	"errors"
	"net/mail"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/OpenTodoApp/opentodo/internal/audit"
	"github.com/OpenTodoApp/opentodo/internal/ids"
)

// Profile (OpenSpec change settings-refresh, design D10): every user changes
// their own name, email and picture. Server-side account data like the name set
// at sign-up: never an op, never synced. The picture's bytes live in
// <data>/avatars (internal/httpapi/avatars.go); user_profiles keeps its version.

var (
	ErrInvalidName = errors.New("enter a name of 1 to 80 characters")
	// ErrInvalidLink: an email change link that is unknown, used or expired.
	ErrInvalidLink = errors.New("this link is not valid any more")
	// ErrEmailManaged: the account signs in only through single sign-on, so its
	// email comes from the provider.
	ErrEmailManaged = errors.New("this account's email is managed by its sign-in provider")
	ErrSameEmail    = errors.New("this is already the account's email")
)

// EmailChangeTTL is how long an email change link stays valid.
const EmailChangeTTL = 24 * time.Hour

// MaxNameLength is the longest display name, in characters.
const MaxNameLength = 80

// ProfileInfo is the account data the Profile card shows beyond the User.
type ProfileInfo struct {
	// AvatarVersion is 0 without a picture; it is part of the picture's address.
	AvatarVersion int `json:"avatarVersion"`
	// PendingEmail waits for the link sent to it, when there is one.
	PendingEmail string `json:"pendingEmail,omitempty"`
	// EmailManagedBy names the sign-in provider of an account that signs in only
	// through single sign-on; such an account cannot change its email here.
	EmailManagedBy string `json:"emailManagedBy,omitempty"`
	// EmailVerified reports that the holder of the address opened a link sent
	// to it; an unverified address can be confirmed with a link (#1194).
	EmailVerified bool `json:"emailVerified"`
}

// Profile reads the account's profile data; pending changes past their link's
// expiry are not reported.
func (s *Service) Profile(ctx context.Context, u *User) (*ProfileInfo, error) {
	var p ProfileInfo
	var pending sql.NullString
	var sentAt sql.NullInt64
	err := s.db.QueryRowContext(ctx, `SELECT COALESCE(MAX(p.avatar_version, 0), 0), p.pending_email, p.pending_email_sent_at, u.email_verified_at IS NOT NULL FROM users u
		LEFT JOIN user_profiles p ON p.user_id = u.id WHERE u.id = ?`, u.ID).
		Scan(&p.AvatarVersion, &pending, &sentAt, &p.EmailVerified)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	if pending.Valid && sentAt.Valid && s.clock().Before(time.UnixMilli(sentAt.Int64).Add(EmailChangeTTL)) {
		p.PendingEmail = pending.String
	}
	if p.EmailManagedBy, err = s.emailManagedBy(ctx, u); err != nil {
		return nil, err
	}
	return &p, nil
}

// emailManagedBy returns the issuer of a linked identity when the account can
// sign in only through single sign-on: it has no password, or SSO-only mode
// keeps it from signing in locally.
func (s *Service) emailManagedBy(ctx context.Context, u *User) (string, error) {
	var issuer, hash string
	err := s.db.QueryRowContext(ctx, `SELECT i.issuer, u.password_hash FROM identities i JOIN users u ON u.id = i.user_id
		WHERE i.user_id = ? ORDER BY i.created_at LIMIT 1`, u.ID).Scan(&issuer, &hash)
	if errors.Is(err, sql.ErrNoRows) {
		return "", nil
	}
	if err != nil {
		return "", err
	}
	if hash == "" || !s.LocalLoginAllowed(ctx, u) {
		return issuer, nil
	}
	return "", nil
}

// CleanName trims a display name and checks it: 1 to 80 characters, no control
// characters.
func CleanName(name string) (string, error) {
	name = strings.TrimSpace(name)
	if name == "" || utf8.RuneCountInString(name) > MaxNameLength || strings.IndexFunc(name, unicode.IsControl) >= 0 {
		return "", ErrInvalidName
	}
	return name, nil
}

// SetName changes the account's display name and records account.name_changed.
func (s *Service) SetName(ctx context.Context, userID, name string) (*User, error) {
	name, err := CleanName(name)
	if err != nil {
		return nil, err
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	res, err := tx.ExecContext(ctx, "UPDATE users SET name = ? WHERE id = ?", name, userID)
	if err != nil {
		return nil, err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return nil, ErrNotFound
	}
	if err := s.audit.RecordTx(ctx, tx, audit.NameChanged(userID)); err != nil {
		return nil, err
	}
	u, err := userByID(ctx, tx, userID)
	if err != nil {
		return nil, err
	}
	return u, tx.Commit()
}

// checkNewEmail normalizes and validates a new address for u and checks that no
// other account uses it. With confirmSame, the account's own address is accepted
// while it is unverified, so a link can confirm it (confirm-current-email).
func (s *Service) checkNewEmail(ctx context.Context, q rowQuerier, u *User, email string, confirmSame bool) (string, error) {
	email = normalizeEmail(email)
	if addr, err := mail.ParseAddress(email); err != nil || addr.Name != "" || addr.Address != email || len(email) > 320 {
		return "", ErrInvalidEmail
	}
	if email == normalizeEmail(u.Email) {
		var verified bool
		if err := q.QueryRowContext(ctx, "SELECT email_verified_at IS NOT NULL FROM users WHERE id = ?", u.ID).Scan(&verified); err != nil {
			return "", err
		}
		if !confirmSame || verified {
			return "", ErrSameEmail
		}
		return email, nil
	}
	var n int
	if err := q.QueryRowContext(ctx, "SELECT COUNT(*) FROM users WHERE email = ? AND id <> ?", email, u.ID).Scan(&n); err != nil {
		return "", err
	}
	if n > 0 {
		return "", ErrEmailTaken
	}
	return email, nil
}

// RequestEmailChange stores email as the account's pending address and returns
// the secret of a 24-hour confirmation link; a newer request replaces earlier
// ones. Records account.email_change_requested. CancelEmailChange drops the
// request again when the link could not be sent.
//
// An account whose email its sign-in provider manages cannot change it, but may
// confirm its current, unconfirmed address the same way (checkNewEmail refuses a
// confirmed one): single sign-on may have created it from an address nobody
// confirmed, and the link is its only way to prove the mailbox (#2174).
func (s *Service) RequestEmailChange(ctx context.Context, u *User, email string) (secret, normalized string, err error) {
	if by, err := s.emailManagedBy(ctx, u); err != nil {
		return "", "", err
	} else if by != "" && normalizeEmail(email) != normalizeEmail(u.Email) {
		return "", "", ErrEmailManaged
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return "", "", err
	}
	defer tx.Rollback()
	if normalized, err = s.checkNewEmail(ctx, tx, u, email, true); err != nil {
		return "", "", err
	}
	now := s.clock()
	if _, err := tx.ExecContext(ctx, "DELETE FROM email_changes WHERE user_id = ?", u.ID); err != nil {
		return "", "", err
	}
	secret = "ote_" + ids.Secret(32)
	if _, err := tx.ExecContext(ctx, "INSERT INTO email_changes(token_hash,user_id,email,created_at,expires_at) VALUES(?,?,?,?,?)",
		hashToken(secret), u.ID, normalized, now.UnixMilli(), now.Add(EmailChangeTTL).UnixMilli()); err != nil {
		return "", "", err
	}
	if _, err := tx.ExecContext(ctx, `INSERT INTO user_profiles(user_id,pending_email,pending_email_sent_at) VALUES(?,?,?)
		ON CONFLICT(user_id) DO UPDATE SET pending_email = excluded.pending_email, pending_email_sent_at = excluded.pending_email_sent_at`,
		u.ID, normalized, now.UnixMilli()); err != nil {
		return "", "", err
	}
	if err := s.audit.RecordTx(ctx, tx, audit.EmailChangeRequested(u.ID)); err != nil {
		return "", "", err
	}
	return secret, normalized, tx.Commit()
}

// CancelEmailChange forgets the account's pending address and its links.
func (s *Service) CancelEmailChange(ctx context.Context, userID string) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err := tx.ExecContext(ctx, "DELETE FROM email_changes WHERE user_id = ?", userID); err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, "UPDATE user_profiles SET pending_email = NULL, pending_email_sent_at = NULL WHERE user_id = ?", userID); err != nil {
		return err
	}
	return tx.Commit()
}

// ConfirmEmailChange applies the change a link names, for the account it was
// sent for: ErrInvalidLink when the link is unknown, used or expired, and
// ErrForbidden when another account opens it. Sessions stay signed in.
func (s *Service) ConfirmEmailChange(ctx context.Context, u *User, secret string) (*User, error) {
	managedBy, err := s.emailManagedBy(ctx, u)
	if err != nil {
		return nil, err
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	var owner, email string
	var expires int64
	err = tx.QueryRowContext(ctx, "SELECT user_id, email, expires_at FROM email_changes WHERE token_hash = ?", hashToken(secret)).Scan(&owner, &email, &expires)
	if errors.Is(err, sql.ErrNoRows) || (err == nil && s.clock().UnixMilli() >= expires) {
		return nil, ErrInvalidLink
	}
	if err != nil {
		return nil, err
	}
	if owner != u.ID {
		return nil, ErrForbidden
	}
	// A managed address may only be confirmed, never changed (#2174).
	if managedBy != "" && normalizeEmail(email) != normalizeEmail(u.Email) {
		return nil, ErrEmailManaged
	}
	if _, err := s.checkNewEmail(ctx, tx, u, email, true); err != nil {
		return nil, err
	}
	out, err := s.applyEmailTx(ctx, tx, u.ID, email, true)
	if err != nil {
		return nil, err
	}
	return out, tx.Commit()
}

// ChangeEmailNow changes the account's email at once, for a server without
// outgoing email: the recent confirmation the route requires is the guard.
func (s *Service) ChangeEmailNow(ctx context.Context, u *User, email string) (*User, error) {
	if by, err := s.emailManagedBy(ctx, u); err != nil {
		return nil, err
	} else if by != "" {
		return nil, ErrEmailManaged
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	email, err = s.checkNewEmail(ctx, tx, u, email, false)
	if err != nil {
		return nil, err
	}
	out, err := s.applyEmailTx(ctx, tx, u.ID, email, false)
	if err != nil {
		return nil, err
	}
	return out, tx.Commit()
}

// applyEmailTx sets the account's email. confirmed records that the holder
// opened a link sent to it; an unconfirmed change clears the verification, so
// single sign-on no longer links to the account by email (sso-email-verified).
func (s *Service) applyEmailTx(ctx context.Context, tx *sql.Tx, userID, email string, confirmed bool) (*User, error) {
	var verifiedAt any
	if confirmed {
		verifiedAt = s.clock().UnixMilli()
	}
	if _, err := tx.ExecContext(ctx, "UPDATE users SET email = ?, email_verified_at = ? WHERE id = ?", email, verifiedAt, userID); err != nil {
		if strings.Contains(err.Error(), "UNIQUE") {
			return nil, ErrEmailTaken
		}
		return nil, err
	}
	if _, err := tx.ExecContext(ctx, "UPDATE user_profiles SET pending_email = NULL, pending_email_sent_at = NULL WHERE user_id = ?", userID); err != nil {
		return nil, err
	}
	if _, err := tx.ExecContext(ctx, "DELETE FROM email_changes WHERE user_id = ?", userID); err != nil {
		return nil, err
	}
	if err := s.audit.RecordTx(ctx, tx, audit.EmailChanged(userID)); err != nil {
		return nil, err
	}
	return userByID(ctx, tx, userID)
}

// Where an account's picture came from (oidc-profile-pictures): a person's
// upload is never replaced by the provider's picture.
const (
	AvatarSourceUpload   = "upload"
	AvatarSourceProvider = "provider"
)

// AvatarSource is the account's picture provenance: Source is "upload",
// "provider" or "" (no picture, or one from before provenance was recorded);
// ProviderURL is the last provider address synced, kept after a removal so the
// same address is not fetched again.
type AvatarSource struct {
	Version     int
	Source      string
	ProviderURL string
}

// AvatarSource reads the account's picture provenance.
func (s *Service) AvatarSource(ctx context.Context, userID string) (AvatarSource, error) {
	var a AvatarSource
	var src, u sql.NullString
	err := s.db.QueryRowContext(ctx, `SELECT COALESCE(MAX(p.avatar_version, 0), 0), p.avatar_source, p.avatar_provider_url FROM users u
		LEFT JOIN user_profiles p ON p.user_id = u.id WHERE u.id = ?`, userID).Scan(&a.Version, &src, &u)
	if errors.Is(err, sql.ErrNoRows) {
		return a, ErrNotFound
	}
	a.Source, a.ProviderURL = src.String, u.String
	return a, err
}

// BumpAvatar records that the account's picture was set or removed by the
// person: set says which, and the new version is returned (0 when removed).
// Records account.avatar_changed. The caller writes or deletes the file first.
func (s *Service) BumpAvatar(ctx context.Context, userID string, set bool) (int, error) {
	source := AvatarSourceUpload
	if !set {
		source = ""
	}
	return s.SetAvatar(ctx, userID, set, source, "")
}

// SetAvatar is BumpAvatar with the picture's provenance: source and, for a
// provider's picture, the address it came from. A removal (set false) keeps
// the stored provider address when providerURL is "", so a removed provider
// picture is not fetched again.
func (s *Service) SetAvatar(ctx context.Context, userID string, set bool, source, providerURL string) (int, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return 0, err
	}
	defer tx.Rollback()
	var version int
	if err := tx.QueryRowContext(ctx, `SELECT COALESCE(p.avatar_version, 0) FROM users u
		LEFT JOIN user_profiles p ON p.user_id = u.id WHERE u.id = ?`, userID).Scan(&version); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return 0, ErrNotFound
		}
		return 0, err
	}
	if version < 0 {
		version = -version
	}
	// A removed picture keeps its last version negated, so the next one gets a
	// new address even after a remove.
	next := version + 1
	stored := next
	if !set {
		stored, next = -version, 0
	}
	if _, err := tx.ExecContext(ctx, `INSERT INTO user_profiles(user_id,avatar_version,avatar_source,avatar_provider_url) VALUES(?,?,?,?)
		ON CONFLICT(user_id) DO UPDATE SET avatar_version = excluded.avatar_version, avatar_source = excluded.avatar_source,
		avatar_provider_url = COALESCE(excluded.avatar_provider_url, user_profiles.avatar_provider_url)`,
		userID, stored, nullString(source), nullString(providerURL)); err != nil {
		return 0, err
	}
	if err := s.audit.RecordTx(ctx, tx, audit.AvatarChanged(userID)); err != nil {
		return 0, err
	}
	return next, tx.Commit()
}

// AvatarVersion is the account's picture version, 0 without a picture.
func (s *Service) AvatarVersion(ctx context.Context, userID string) (int, error) {
	var v int
	err := s.db.QueryRowContext(ctx, `SELECT COALESCE(MAX(p.avatar_version, 0), 0) FROM users u
		LEFT JOIN user_profiles p ON p.user_id = u.id WHERE u.id = ?`, userID).Scan(&v)
	if errors.Is(err, sql.ErrNoRows) {
		return 0, ErrNotFound
	}
	return v, err
}

func userByID(ctx context.Context, q rowQuerier, id string) (*User, error) {
	var u User
	err := q.QueryRowContext(ctx, "SELECT id,email,name,role,created_at FROM users WHERE id = ?", id).
		Scan(&u.ID, &u.Email, &u.Name, &u.Role, &u.CreatedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	}
	return &u, err
}

// nullString stores "" as NULL.
func nullString(v string) any {
	if v == "" {
		return nil
	}
	return v
}
