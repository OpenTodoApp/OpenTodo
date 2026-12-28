package supporter

import (
	"crypto/ed25519"
	"errors"
	"strings"
	"testing"
)

const user = "11111111-2222-4333-8444-555555555555"

func testKey(b byte) ed25519.PrivateKey {
	seed := make([]byte, ed25519.SeedSize)
	seed[0] = b
	return ed25519.NewKeyFromSeed(seed)
}

func verifier(k ...ed25519.PrivateKey) (v Verifier) {
	for _, p := range k {
		v = append(v, p.Public().(ed25519.PublicKey))
	}
	return v
}

func badge() Badge {
	return Badge{Account: AccountCode(user), Year: 2026, Day: "2026-12-28", Stamps: []string{StampFirstDay}}
}

func sign(t testing.TB, k ed25519.PrivateKey, b Badge) string {
	t.Helper()
	s, err := Sign(k, b)
	if err != nil {
		t.Fatal(err)
	}
	return s
}

// raw signs any payload, as someone with the signing key could.
func raw(k ed25519.PrivateKey, payload string) string {
	text := version + "." + b64.EncodeToString([]byte(payload))
	return text + "." + b64.EncodeToString(ed25519.Sign(k, []byte(text)))
}

func TestOfficialKeysParse(t *testing.T) { Official() }

func TestCheck(t *testing.T) {
	k := testKey(1)
	key := sign(t, k, badge())
	b, err := verifier(testKey(2), k).Check(key, user)
	if err != nil || b.Year != 2026 || b.Stamps[0] != StampFirstDay {
		t.Fatalf("%+v %v", b, err)
	}
	if len(key) > MaxKeyLen {
		t.Fatal(len(key))
	}
}

func TestCheckRefuses(t *testing.T) {
	k := testKey(1)
	v := verifier(k)
	good := sign(t, k, badge())
	parts := strings.Split(good, ".")
	other := badge()
	other.Year = 2020
	forged := strings.Split(sign(t, testKey(2), other), ".")
	account := AccountCode(user)
	for name, tc := range map[string]struct {
		key  string
		want error
	}{
		"empty":               {"", ErrInvalid},
		"another signer":      {sign(t, testKey(2), badge()), ErrInvalid},
		"payload swapped":     {parts[0] + "." + forged[1] + "." + parts[2], ErrInvalid},
		"no signature":        {parts[0] + "." + parts[1] + ".", ErrInvalid},
		"short signature":     {good[:len(good)-1], ErrInvalid},
		"trailing byte":       {good + "A", ErrInvalid},
		"trailing newline":    {good + "\n", ErrInvalid},
		"padding":             {good + "==", ErrInvalid},
		"newline in payload":  {parts[0] + "." + parts[1] + "\n." + parts[2], ErrInvalid},
		"unknown version":     {"OT2." + parts[1] + "." + parts[2], ErrInvalid},
		"a fourth part":       {good + ".x", ErrInvalid},
		"over 512 characters": {good + strings.Repeat("A", MaxKeyLen), ErrInvalid},
		"signed, not JSON":    {raw(k, "hello"), ErrInvalid},
		"signed, bad day":     {raw(k, `{"a":"`+account+`","y":2026,"d":"yesterday"}`), ErrInvalid},
		"signed, bad year":    {raw(k, `{"a":"`+account+`","y":1,"d":"2026-12-28"}`), ErrInvalid},
		"signed, bad stamp":   {raw(k, `{"a":"`+account+`","y":2026,"d":"2026-12-28","s":["<b>"]}`), ErrInvalid},
		"signed, no account":  {raw(k, `{"y":2026,"d":"2026-12-28"}`), ErrInvalid},
	} {
		if _, err := v.Check(tc.key, user); !errors.Is(err, tc.want) {
			t.Errorf("%s: %v", name, err)
		}
	}
	if _, err := v.Check(good, "someone else"); !errors.Is(err, ErrOtherAccount) {
		t.Errorf("another account: %v", err)
	}
	if _, err := (Verifier{}).Check(good, user); !errors.Is(err, ErrInvalid) {
		t.Errorf("no trusted key: %v", err)
	}
}

// A stamp or a field that this version does not know must not cost the badge.
func TestCheckKeepsWhatIsNew(t *testing.T) {
	k := testKey(1)
	b, err := verifier(k).Check(raw(k, `{"a":"`+AccountCode(user)+`","y":2027,"d":"2027-01-01","s":["moon"],"z":1}`), user)
	if err != nil || b.Stamps[0] != "moon" {
		t.Fatalf("%+v %v", b, err)
	}
}

func TestSignRefuses(t *testing.T) {
	b := badge()
	b.Account = "short"
	if _, err := Sign(testKey(1), b); err == nil {
		t.Error("an account code of the wrong form was signed")
	}
	if _, err := Sign(nil, badge()); err == nil {
		t.Error("signed without a key")
	}
}

func FuzzCheck(f *testing.F) {
	k := testKey(1)
	good := sign(f, k, badge())
	f.Add(good)
	f.Add("OT1..")
	f.Fuzz(func(t *testing.T, s string) {
		if _, err := verifier(k).Check(s, user); err == nil && s != good {
			t.Fatalf("accepted %q", s)
		}
	})
}
