// Package supporter is the supporter's badge as a signed key (OpenSpec change
// supporting-member, design D2): made by cmd/opentodo-supporter, checked by the
// server without asking anyone. A key opens nothing: it is a thank-you, valid
// for one account.
package supporter

import (
	"crypto/ed25519"
	"crypto/sha256"
	_ "embed"
	"encoding/base64"
	"encoding/json"
	"errors"
	"regexp"
	"slices"
	"strings"
	"time"
)

const (
	// MaxKeyLen is the longest key, in bytes.
	MaxKeyLen = 512
	version   = "OT1"
	// FirstYear is the year of the first stamp.
	FirstYear = 2026
	maxStamps = 8
)

// The special stamps a key can carry beside those of the years. A name that a
// version does not know is kept and not shown, so new ones stay additive.
const (
	// StampFirstDay is for those who supported before the badge existed.
	StampFirstDay = "first"
	// StampHelper is for those who help with code, words or time.
	StampHelper = "helper"
)

var (
	// ErrInvalid is a key that is malformed or whose signature does not match.
	ErrInvalid = errors.New("the key is not valid")
	// ErrOtherAccount is a genuine key made for another account.
	ErrOtherAccount = errors.New("the key was made for another account")

	accountCode = regexp.MustCompile(`^[A-Za-z0-9_-]{43}$`)
	// keyForm comes first because encoding/base64 skips line breaks.
	keyForm   = regexp.MustCompile(`^OT1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$`)
	stampName = regexp.MustCompile(`^[a-z]{1,16}$`)
	b64       = base64.RawURLEncoding.Strict()
)

// Badge is what a key says.
type Badge struct {
	// Account is the code of the account the key is for.
	Account string `json:"a"`
	// Year is the first year of support.
	Year int `json:"y"`
	// Day is the day the key was made, YYYY-MM-DD.
	Day string `json:"d"`
	// Stamps are the special stamps, if any.
	Stamps []string `json:"s,omitempty"`
}

// AccountCode is the code of the account with this user id. The id is random,
// so the code tells nothing about the person or the server; it is no secret.
func AccountCode(userID string) string {
	sum := sha256.Sum256([]byte("opentodo-supporter:" + userID))
	return b64.EncodeToString(sum[:])
}

// ValidAccountCode reports whether s has the form of an account code.
func ValidAccountCode(s string) bool {
	raw, err := b64.DecodeString(s)
	return accountCode.MatchString(s) && err == nil && len(raw) == sha256.Size
}

func (b Badge) valid() bool {
	if !ValidAccountCode(b.Account) || b.Year < FirstYear-10 || b.Year > 9999 || len(b.Stamps) > maxStamps {
		return false
	}
	if _, err := time.Parse(time.DateOnly, b.Day); err != nil {
		return false
	}
	return !slices.ContainsFunc(b.Stamps, func(s string) bool { return !stampName.MatchString(s) })
}

// Sign makes the key of b.
func Sign(key ed25519.PrivateKey, b Badge) (string, error) {
	if len(key) != ed25519.PrivateKeySize || !b.valid() {
		return "", ErrInvalid
	}
	payload, err := json.Marshal(b)
	if err != nil {
		return "", err
	}
	text := version + "." + b64.EncodeToString(payload)
	return text + "." + b64.EncodeToString(ed25519.Sign(key, []byte(text))), nil
}

// Verifier checks keys against the public keys it trusts.
type Verifier []ed25519.PublicKey

//go:embed public-keys.json
var publicKeys []byte

// Official trusts the project's public keys (public-keys.json, newest last).
// The list may hold two while one replaces the other.
func Official() Verifier {
	v, err := parsePublicKeys(publicKeys)
	if err != nil {
		panic("supporter: public-keys.json: " + err.Error()) // embedded; a test reads it
	}
	return v
}

func parsePublicKeys(data []byte) (Verifier, error) {
	var list []string
	if err := json.Unmarshal(data, &list); err != nil {
		return nil, err
	}
	var v Verifier
	for _, s := range list {
		raw, err := b64.DecodeString(s)
		if err != nil || len(raw) != ed25519.PublicKeySize {
			return nil, errors.New("not an Ed25519 public key in base64url")
		}
		v = append(v, raw)
	}
	return v, nil
}

// Check returns what key says when a trusted key signed it for the account of
// userID. The signature is checked before anything of the payload is read.
func (v Verifier) Check(key, userID string) (Badge, error) {
	if len(key) > MaxKeyLen || !keyForm.MatchString(key) {
		return Badge{}, ErrInvalid
	}
	parts := strings.Split(key, ".")
	sig, err := b64.DecodeString(parts[2])
	if err != nil || len(sig) != ed25519.SignatureSize {
		return Badge{}, ErrInvalid
	}
	text := []byte(parts[0] + "." + parts[1])
	if !slices.ContainsFunc(v, func(pub ed25519.PublicKey) bool { return ed25519.Verify(pub, text, sig) }) {
		return Badge{}, ErrInvalid
	}
	payload, err := b64.DecodeString(parts[1])
	if err != nil {
		return Badge{}, ErrInvalid
	}
	var b Badge
	if json.Unmarshal(payload, &b) != nil || !b.valid() {
		return Badge{}, ErrInvalid
	}
	if b.Account != AccountCode(userID) {
		return Badge{}, ErrOtherAccount
	}
	return b, nil
}
