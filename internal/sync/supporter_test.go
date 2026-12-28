package sync

import (
	"context"
	"crypto/ed25519"
	"errors"
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/supporter"
)

// A badge that is not the author's is refused on every write (OpenSpec change
// supporting-member, design D3).

func supporterKey(t *testing.T, seed byte, user string) (supporter.Verifier, string) {
	t.Helper()
	s := make([]byte, ed25519.SeedSize)
	s[0] = seed
	priv := ed25519.NewKeyFromSeed(s)
	key, err := supporter.Sign(priv, supporter.Badge{Account: supporter.AccountCode(user), Year: 2026, Day: "2026-12-28"})
	if err != nil {
		t.Fatal(err)
	}
	pub, _ := priv.Public().(ed25519.PublicKey)
	return supporter.Verifier{pub}, key
}

func TestSupporterKeyCheckedOnEveryWrite(t *testing.T) {
	ctx := context.Background()
	s := newTestService(t)
	trusted, mine := supporterKey(t, 1, "u")
	_, forged := supporterKey(t, 2, "u")
	_, others := supporterKey(t, 1, "v")
	s.SetSupporterKeys(trusted)
	stored := func() string {
		t.Helper()
		p, err := s.Get(ctx, "u", "user_prefs", "me")
		if err != nil {
			t.Fatal(err)
		}
		return StringOf(p["supporter"])
	}
	set := func(id, v string, ts int64) Op { return op(id, "user_prefs", "me", "supporter", v, ts, "A") }

	for i, v := range []string{quoted(forged), quoted(others), quoted("OT1.x.y"), quoted("  ")} {
		id := string(rune('a' + i))
		// Through sync the op is refused alone, and the rest of the push applies.
		res, err := s.Apply(ctx, "u", []Op{set(id, v, 1000), op(id+"2", "user_prefs", "me", "week_start", `"mon"`, 1000+int64(i), "A")})
		if err != nil || res.Applied != 1 || len(res.Rejected) != 1 || res.Rejected[0].Reason != ReasonInvalid {
			t.Fatalf("%s: %+v %v", v, res, err)
		}
		// A strict write (REST, imports) applies nothing.
		var rej *RejectedError
		if _, err := s.ApplyStrict(ctx, "u", []Op{set(id+"3", v, 1000)}); !errors.As(err, &rej) || rej.Reason != ReasonInvalid {
			t.Fatalf("strict %s: %v", v, err)
		}
		if stored() != "" {
			t.Fatal("a refused key was stored")
		}
	}

	if res, err := s.Apply(ctx, "u", []Op{set("k", quoted(mine), 2000)}); err != nil || res.Applied != 1 || stored() != mine {
		t.Fatalf("%+v %v", res, err)
	}
	// A new public key: the badge stored before stays, and its op sent again is a duplicate.
	other, _ := supporterKey(t, 3, "u")
	s.SetSupporterKeys(other)
	if res, err := s.Apply(ctx, "u", []Op{set("k", quoted(mine), 2000)}); err != nil || res.Duplicates != 1 || stored() != mine {
		t.Fatalf("%+v %v", res, err)
	}
	// Taking it off needs no key.
	if res, err := s.Apply(ctx, "u", []Op{set("off", `""`, 3000)}); err != nil || res.Applied != 1 || stored() != "" {
		t.Fatalf("%+v %v", res, err)
	}
}
