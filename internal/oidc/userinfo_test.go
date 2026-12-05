package oidc

import "testing"

// TestMergeUserinfo (issue #2494): UserInfo fills only what the identity token
// leaves out, keeps a token's own email_verified, and is ignored for another subject.
func TestMergeUserinfo(t *testing.T) {
	u := &UserinfoClaims{Subject: "s1", Email: "a@example.com", EmailVerified: ClaimBool{Present: true, Value: true}, Name: "A", PreferredUsername: "a", Picture: "https://p/a.png"}
	c := &Claims{Subject: "s1"}
	if !MergeUserinfo(c, u) || c.Email != "a@example.com" || !c.EmailVerified.Value || c.Name != "A" || c.PreferredUsername != "a" || c.Picture != "https://p/a.png" {
		t.Fatalf("filled = %+v", c)
	}
	c = &Claims{Subject: "s1", Email: "token@example.com", Name: "Token"}
	MergeUserinfo(c, u)
	if c.Email != "token@example.com" || c.Name != "Token" || c.EmailVerified.Present {
		t.Fatalf("the identity token's claims must win: %+v", c)
	}
	c = &Claims{Subject: "s1", EmailVerified: ClaimBool{Present: true, Value: false}}
	MergeUserinfo(c, u)
	if c.Email != "a@example.com" || c.EmailVerified.Value {
		t.Fatalf("a token's own email_verified must stay: %+v", c)
	}
	c = &Claims{Subject: "s2"}
	if MergeUserinfo(c, u) || c.Email != "" {
		t.Fatalf("another subject must be ignored: %+v", c)
	}
}
