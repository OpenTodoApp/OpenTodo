// Package crypt is the content cryptography of end-to-end encryption for the
// command-line client (OpenSpec change mcp-projects, design D7): the same format
// as web/src/lib/crypto.ts, on the Go standard library only. It is imported by
// internal/cli and never by the server, which runs no content cryptography; a
// test over the server's dependencies keeps it that way.
//
//	value   "enc:v1:" + base64url(nonce(12) || AES-256-GCM(plaintext, aad))
//	aad     entity + "\x00" + entityId + "\x00" + field
//	value   "enc:v2:" + base64url(stamp(8) || nonce(12) || AES-256-GCM(plaintext, aad))
//	aad     "opentodo/e2ee/v2\x00" + entity + "\x00" + entityId + "\x00" + field + "\x00" || stamp(8)
//	        where the stamp is the timestamp of the op that carries the value
//	        (OpenSpec change e2ee-rollback)
//	seal    base64url(counter(8) || nonce(12) || AES-256-GCM("", aad)), the key record's MAC
//	aad     "opentodo/e2ee/record/v1\x00" || counter, version, kdf, iterations (8 each) || salt || wraps
//	DEK     wrapped (RFC 3394 AES-KW) under a PBKDF2-SHA-256 passphrase key and
//	        under an HKDF-SHA-256 recovery key
//
// Known-answer vectors shared with the browser (web/src/lib/e2ee.vectors.json)
// pin every function here.
package crypt

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/hkdf"
	"crypto/pbkdf2"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base32"
	"encoding/base64"
	"encoding/binary"
	"errors"
	"fmt"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/OpenTodoApp/opentodo/internal/e2ee"
)

const (
	// KeyBytes is the size of the account key (AES-256).
	KeyBytes   = 32
	nonceBytes = 12
	tagBytes   = 16
	// RecoveryInfo is the HKDF context of the recovery key's wrapping key.
	RecoveryInfo = "opentodo/e2ee/recovery-kek/v1"
)

// Iteration bounds accepted from a key record, as devices accept them
// (ACCEPTED_ITERATIONS in web/src/lib/crypto.ts) and as the server stores them
// (e2ee.MinIterations, e2ee.MaxIterations). Variables only so tests can use the
// small iteration count of the shared vectors.
var (
	MinIterations = 600_000
	MaxIterations = 10_000_000
)

var (
	// ErrDecrypt: the value is not authentic for this key and location.
	ErrDecrypt = errors.New("cannot decrypt this value")
	// ErrWrongSecret: the passphrase or recovery key did not unwrap the account key.
	ErrWrongSecret = errors.New("the passphrase or recovery key is not correct")
	// ErrRecoveryFormat: a recovery key was mistyped.
	ErrRecoveryFormat = errors.New("this is not a valid recovery key; check for typos")
	// ErrStampMismatch: an authentic v2 value arrived in an op with another
	// timestamp than the one it was sealed for, so an older value served again.
	ErrStampMismatch = errors.New("the server sent an older version of this value")
	// ErrIterations: the key record's derivation cost is outside the accepted range.
	ErrIterations = errors.New("the key record's key derivation iterations are outside the accepted range")
)

var b64 = base64.RawURLEncoding

func aad(entity, id, field string) []byte {
	return []byte(entity + "\x00" + id + "\x00" + field)
}

func gcm(key []byte) (cipher.AEAD, error) {
	if len(key) != KeyBytes {
		return nil, fmt.Errorf("account key must be %d bytes", KeyBytes)
	}
	blk, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}
	return cipher.NewGCM(blk)
}

// WriteV2 switches ot's writers to the v2 envelope (OpenSpec change
// e2ee-rollback, design D8). It stays false in the reader release: ot opens v2
// values but writes v1 until the writer release turns this on, together with
// WRITE_V2 in web/src/lib/e2eeEnvelope.ts.
const WriteV2 = e2ee.WriterRelease

// Seal encrypts one content value for entity/id/field with a fresh random
// nonce. With WriteV2 it writes a v2 envelope stamped now; the server makes the
// stamp the timestamp of the op it stores.
func Seal(key []byte, entity, id, field, plaintext string) (string, error) {
	if WriteV2 {
		return SealV2(key, time.Now().UnixMilli(), entity, id, field, plaintext)
	}
	nonce := make([]byte, nonceBytes)
	if _, err := rand.Read(nonce); err != nil {
		return "", err
	}
	return SealWithNonce(key, nonce, entity, id, field, plaintext)
}

// SealFor seals one content value for an op with timestamp ts that ot uploads
// itself (ot vault): v2 bound to ts with WriteV2, v1 otherwise.
func SealFor(key []byte, ts int64, entity, id, field, plaintext string) (string, error) {
	if WriteV2 {
		return SealV2(key, ts, entity, id, field, plaintext)
	}
	nonce := make([]byte, nonceBytes)
	if _, err := rand.Read(nonce); err != nil {
		return "", err
	}
	return SealWithNonce(key, nonce, entity, id, field, plaintext)
}

// SealWithNonce is Seal with a given nonce, for known-answer tests only.
func SealWithNonce(key, nonce []byte, entity, id, field, plaintext string) (string, error) {
	g, err := gcm(key)
	if err != nil {
		return "", err
	}
	if len(nonce) != nonceBytes {
		return "", errors.New("nonce must be 12 bytes")
	}
	out := g.Seal(append([]byte(nil), nonce...), nonce, []byte(plaintext), aad(entity, id, field))
	return e2ee.PrefixV1 + b64.EncodeToString(out), nil
}

func aadV2(entity, id, field string, stamp int64) []byte {
	return binary.BigEndian.AppendUint64([]byte("opentodo/e2ee/v2\x00"+entity+"\x00"+id+"\x00"+field+"\x00"), uint64(stamp))
}

// SealV2 encrypts one content value as a v2 envelope stamped with ts, the
// timestamp of the op that carries it.
func SealV2(key []byte, ts int64, entity, id, field, plaintext string) (string, error) {
	nonce := make([]byte, nonceBytes)
	if _, err := rand.Read(nonce); err != nil {
		return "", err
	}
	return SealV2WithNonce(key, nonce, ts, entity, id, field, plaintext)
}

// SealV2WithNonce is SealV2 with a given nonce, for known-answer tests only.
func SealV2WithNonce(key, nonce []byte, ts int64, entity, id, field, plaintext string) (string, error) {
	g, err := gcm(key)
	if err != nil {
		return "", err
	}
	if len(nonce) != nonceBytes {
		return "", errors.New("nonce must be 12 bytes")
	}
	if ts < 1 || ts > e2ee.MaxStamp {
		return "", errors.New("the stamp must be a positive millisecond timestamp")
	}
	out := binary.BigEndian.AppendUint64(nil, uint64(ts))
	out = append(out, nonce...)
	out = g.Seal(out, nonce, []byte(plaintext), aadV2(entity, id, field, ts))
	return e2ee.PrefixV2 + b64.EncodeToString(out), nil
}

// OpenAt decrypts one content value that arrived in an op with timestamp ts. An
// authentic v2 value sealed for another timestamp is ErrStampMismatch: an older
// value served again (e2ee-rollback, design D4). A v1 value opens as with Open.
func OpenAt(key []byte, entity, id, field, value string, ts int64) (string, error) {
	pt, err := Open(key, entity, id, field, value)
	if err != nil {
		return "", err
	}
	if stamp, ok := e2ee.Stamp(value); ok && stamp != ts {
		return "", ErrStampMismatch
	}
	return pt, nil
}

func openV2(key []byte, entity, id, field, value string) (string, error) {
	stamp, ok := e2ee.Stamp(value)
	if !ok {
		return "", ErrDecrypt
	}
	body, err := b64.DecodeString(value[len(e2ee.PrefixV2):])
	if err != nil {
		return "", ErrDecrypt
	}
	g, err := gcm(key)
	if err != nil {
		return "", err
	}
	nonce := body[8 : 8+nonceBytes]
	pt, err := g.Open(nil, nonce, body[8+nonceBytes:], aadV2(entity, id, field, stamp))
	if err != nil || !utf8.Valid(pt) {
		return "", ErrDecrypt
	}
	return string(pt), nil
}

// Open decrypts one content value of either version; ErrDecrypt when it is not
// authentic for this key, entity, id and field. It does not compare a v2 stamp
// with an op's timestamp: a reader that has the op uses OpenAt.
func Open(key []byte, entity, id, field, value string) (string, error) {
	if e2ee.IsV2(value) {
		return openV2(key, entity, id, field, value)
	}
	if !strings.HasPrefix(value, e2ee.PrefixV1) {
		return "", ErrDecrypt
	}
	body, err := b64.DecodeString(value[len(e2ee.PrefixV1):])
	if err != nil || len(body) < nonceBytes+tagBytes {
		return "", ErrDecrypt
	}
	g, err := gcm(key)
	if err != nil {
		return "", err
	}
	pt, err := g.Open(nil, body[:nonceBytes], body[nonceBytes:], aad(entity, id, field))
	if err != nil || !utf8.Valid(pt) {
		return "", ErrDecrypt
	}
	return string(pt), nil
}

var defaultIV = []byte{0xA6, 0xA6, 0xA6, 0xA6, 0xA6, 0xA6, 0xA6, 0xA6}

// Wrap is RFC 3394 AES key wrap with the default initial value.
func Wrap(kek, key []byte) ([]byte, error) {
	if len(key)%8 != 0 || len(key) < 16 {
		return nil, errors.New("key to wrap must be a multiple of 8 bytes, at least 16")
	}
	b, err := aes.NewCipher(kek)
	if err != nil {
		return nil, err
	}
	n := len(key) / 8
	a := append([]byte(nil), defaultIV...)
	r := append([]byte(nil), key...)
	buf := make([]byte, 16)
	for j := range 6 {
		for i := range n {
			copy(buf, a)
			copy(buf[8:], r[i*8:(i+1)*8])
			b.Encrypt(buf, buf)
			binary.BigEndian.PutUint64(a, binary.BigEndian.Uint64(buf[:8])^uint64(n*j+i+1))
			copy(r[i*8:(i+1)*8], buf[8:])
		}
	}
	return append(a, r...), nil
}

// Unwrap reverses Wrap; ErrWrongSecret when the integrity check fails (a wrong
// wrapping key).
func Unwrap(kek, wrapped []byte) ([]byte, error) {
	if len(wrapped)%8 != 0 || len(wrapped) < 24 {
		return nil, ErrWrongSecret
	}
	b, err := aes.NewCipher(kek)
	if err != nil {
		return nil, err
	}
	n := len(wrapped)/8 - 1
	a := append([]byte(nil), wrapped[:8]...)
	r := append([]byte(nil), wrapped[8:]...)
	buf := make([]byte, 16)
	for j := 5; j >= 0; j-- {
		for i := n - 1; i >= 0; i-- {
			binary.BigEndian.PutUint64(buf[:8], binary.BigEndian.Uint64(a)^uint64(n*j+i+1))
			copy(buf[8:], r[i*8:(i+1)*8])
			b.Decrypt(buf, buf)
			copy(a, buf[:8])
			copy(r[i*8:(i+1)*8], buf[8:])
		}
	}
	if subtle.ConstantTimeCompare(a, defaultIV) != 1 {
		return nil, ErrWrongSecret
	}
	return r, nil
}

// PassphraseKEK derives the passphrase's wrapping key (PBKDF2-HMAC-SHA-256).
// Devices normalise the passphrase to Unicode NFC first; the standard library
// has no normaliser, so a passphrase that is not plain ASCII may need the
// recovery key here (see NeedsNormalisation).
func PassphraseKEK(passphrase string, salt []byte, iterations int) ([]byte, error) {
	return pbkdf2.Key(sha256.New, passphrase, salt, iterations, KeyBytes)
}

// NeedsNormalisation reports whether a passphrase has non-ASCII characters,
// which devices NFC-normalise before derivation and this package does not.
func NeedsNormalisation(passphrase string) bool {
	for i := 0; i < len(passphrase); i++ {
		if passphrase[i] >= 0x80 {
			return true
		}
	}
	return false
}

// RecoveryKEK derives the recovery key's wrapping key (HKDF-SHA-256, zero salt).
func RecoveryKEK(raw []byte) ([]byte, error) {
	return hkdf.Key(sha256.New, raw, make([]byte, 32), RecoveryInfo, KeyBytes)
}

var b32 = base32.StdEncoding.WithPadding(base32.NoPadding)

// ParseRecoveryKey reads a typed recovery key like parseRecoveryKey in
// web/src/lib/crypto.ts: case, spaces and dashes are ignored and 0, 1, 8 read as
// O, I, B; 52 base32 characters for 32 bytes, then a 4-character checksum.
func ParseRecoveryKey(text string) ([]byte, error) {
	s := strings.Map(func(r rune) rune {
		switch {
		case r == ' ' || r == '\t' || r == '\n' || r == '\r' || r == '-':
			return -1
		case r == '0':
			return 'O'
		case r == '1':
			return 'I'
		case r == '8':
			return 'B'
		}
		return r
	}, strings.ToUpper(text))
	if len(s) != 56 {
		return nil, ErrRecoveryFormat
	}
	raw, err := b32.DecodeString(s[:52])
	if err != nil || len(raw) < 32 {
		return nil, ErrRecoveryFormat
	}
	raw = raw[:32]
	if b32.EncodeToString(raw) != s[:52] {
		return nil, ErrRecoveryFormat
	}
	sum := sha256.Sum256(raw)
	if b32.EncodeToString(sum[:3])[:4] != s[52:] {
		return nil, ErrRecoveryFormat
	}
	return raw, nil
}

// recordAAD is the additional data of a key record's seal (design D9): a label
// of its own, then fixed-length fields, so no two records share it and no
// content value's additional data (an entity name first, or "opentodo/e2ee/v2")
// can equal it.
func recordAAD(rec e2ee.KeyRecord, counter int64) ([]byte, error) {
	salt, err1 := b64.DecodeString(rec.Salt)
	wp, err2 := b64.DecodeString(rec.WrappedByPassphrase)
	wr, err3 := b64.DecodeString(rec.WrappedByRecovery)
	if err1 != nil || err2 != nil || err3 != nil || len(salt) != e2ee.SaltBytes || len(wp) != e2ee.WrappedKeyBytes || len(wr) != e2ee.WrappedKeyBytes ||
		rec.Version < 1 || rec.KDF < 0 || rec.Iterations < 0 || counter < 1 || counter > e2ee.MaxStamp {
		return nil, errors.New("malformed key record")
	}
	out := []byte(recordSealLabel)
	for _, n := range []int64{counter, int64(rec.Version), int64(rec.KDF), int64(rec.Iterations)} {
		out = binary.BigEndian.AppendUint64(out, uint64(n)) // #nosec G115 -- checked non-negative above
	}
	out = append(out, salt...)
	out = append(out, wp...)
	return append(out, wr...), nil
}

const recordSealLabel = "opentodo/e2ee/record/v1\x00"

// SealRecord returns the seal of a key record (design D9): a GCM tag over the
// record's numbers and wraps under the account key, with a counter the
// devices raise with every upload under that key. The web app holds the key as a non-extractable AES-GCM
// key, so the MAC is AES-GCM itself, over an empty plaintext.
func SealRecord(key []byte, rec e2ee.KeyRecord, counter int64) (string, error) {
	nonce := make([]byte, nonceBytes)
	if _, err := rand.Read(nonce); err != nil {
		return "", err
	}
	return SealRecordWithNonce(key, nonce, rec, counter)
}

// SealRecordWithNonce is SealRecord with a fixed nonce, for the shared vectors.
func SealRecordWithNonce(key, nonce []byte, rec e2ee.KeyRecord, counter int64) (string, error) {
	aad, err := recordAAD(rec, counter)
	if err != nil {
		return "", err
	}
	g, err := gcm(key)
	if err != nil {
		return "", err
	}
	out := binary.BigEndian.AppendUint64(nil, uint64(counter)) // #nosec G115 -- recordAAD checked 1 <= counter <= MaxStamp
	out = append(out, nonce...)
	return b64.EncodeToString(g.Seal(out, nonce, nil, aad)), nil
}

// OpenRecordSeal checks a key record's seal under key and returns its
// counter; ok is false for a record without a seal, one made under
// another key, or one whose numbers or wraps were changed.
func OpenRecordSeal(key []byte, rec e2ee.KeyRecord) (counter int64, ok bool) {
	body, err := b64.Strict().DecodeString(rec.Seal)
	if err != nil || len(body) != e2ee.SealBytes {
		return 0, false
	}
	at := int64(binary.BigEndian.Uint64(body)) // #nosec G115 -- a wrapped value is negative, and recordAAD refuses it
	aad, err := recordAAD(rec, at)
	if err != nil {
		return 0, false
	}
	g, err := gcm(key)
	if err != nil {
		return 0, false
	}
	if _, err := g.Open(nil, body[8:8+nonceBytes], body[8+nonceBytes:], aad); err != nil {
		return 0, false
	}
	return at, true
}

// CheckRecord refuses a key record devices would refuse: an unknown derivation
// or an iteration count outside the accepted range.
func CheckRecord(rec e2ee.KeyRecord) error {
	if rec.KDF != e2ee.KDFPBKDF2SHA256 {
		return fmt.Errorf("unsupported key derivation %d; update ot", rec.KDF)
	}
	if rec.Iterations < MinIterations || rec.Iterations > MaxIterations {
		return fmt.Errorf("%w (%d)", ErrIterations, rec.Iterations)
	}
	return nil
}

// UnlockWithPassphrase unwraps the account key from a key record.
func UnlockWithPassphrase(rec e2ee.KeyRecord, passphrase string) ([]byte, error) {
	if err := CheckRecord(rec); err != nil {
		return nil, err
	}
	salt, err := b64.DecodeString(rec.Salt)
	if err != nil {
		return nil, errors.New("the key record's salt is malformed")
	}
	wrapped, err := b64.DecodeString(rec.WrappedByPassphrase)
	if err != nil {
		return nil, ErrWrongSecret
	}
	kek, err := PassphraseKEK(passphrase, salt, rec.Iterations)
	if err != nil {
		return nil, err
	}
	return Unwrap(kek, wrapped)
}

// UnlockWithRecoveryKey unwraps the account key with the recovery key text.
func UnlockWithRecoveryKey(rec e2ee.KeyRecord, text string) ([]byte, error) {
	if rec.KDF != e2ee.KDFPBKDF2SHA256 {
		return nil, fmt.Errorf("unsupported key derivation %d; update ot", rec.KDF)
	}
	raw, err := ParseRecoveryKey(text)
	if err != nil {
		return nil, err
	}
	kek, err := RecoveryKEK(raw)
	if err != nil {
		return nil, err
	}
	wrapped, err := b64.DecodeString(rec.WrappedByRecovery)
	if err != nil {
		return nil, ErrWrongSecret
	}
	return Unwrap(kek, wrapped)
}
