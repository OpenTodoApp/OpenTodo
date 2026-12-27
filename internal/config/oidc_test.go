package config

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestOIDCEnvIsOptional(t *testing.T) {
	c, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	if c.OIDC.Issuer != "" || c.OIDC.ClientID != "" || c.OIDC.SSOOnly != nil {
		t.Fatalf("OIDC defaults = %+v, want empty", c.OIDC)
	}
	t.Setenv("OPENTODO_OIDC_ISSUER", "https://sso.example.com/realms/home/")
	t.Setenv("OPENTODO_OIDC_CLIENT_ID", "opentodo")
	t.Setenv("OPENTODO_OIDC_SSO_ONLY", "false")
	c, err = Load()
	if err != nil {
		t.Fatal(err)
	}
	if c.OIDC.Issuer != "https://sso.example.com/realms/home" || c.OIDC.ClientID != "opentodo" || c.OIDC.SSOOnly == nil || *c.OIDC.SSOOnly {
		t.Fatalf("OIDC = %+v", c.OIDC)
	}
	t.Setenv("OPENTODO_OIDC_ISSUER", "http://sso.example.com")
	if _, err := Load(); err == nil {
		t.Fatal("http issuer accepted")
	}
	t.Setenv("OPENTODO_OIDC_ISSUER", "")
	t.Setenv("OPENTODO_OIDC_SSO_ONLY", "maybe")
	if _, err := Load(); err == nil {
		t.Fatal("invalid OPENTODO_OIDC_SSO_ONLY accepted")
	}
}

// Every sign-on switch has a variable; unset stays nil, false is a value
// (sso-environment).
func TestOIDCEnvSwitches(t *testing.T) {
	c, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	if o := c.OIDC; o.Scopes != "" || o.AllowProvision != nil || o.ProviderLogout != nil || o.SyncPictures != nil || o.TrustMissingEmailVerified != nil {
		t.Fatalf("OIDC defaults = %+v, want empty", o)
	}
	for name, field := range map[string]func(OIDCEnv) *bool{
		"OPENTODO_OIDC_ALLOW_PROVISION":              func(o OIDCEnv) *bool { return o.AllowProvision },
		"OPENTODO_OIDC_SSO_ONLY":                     func(o OIDCEnv) *bool { return o.SSOOnly },
		"OPENTODO_OIDC_PROVIDER_LOGOUT":              func(o OIDCEnv) *bool { return o.ProviderLogout },
		"OPENTODO_OIDC_SYNC_PICTURES":                func(o OIDCEnv) *bool { return o.SyncPictures },
		"OPENTODO_OIDC_TRUST_MISSING_EMAIL_VERIFIED": func(o OIDCEnv) *bool { return o.TrustMissingEmailVerified },
	} {
		t.Run(name, func(t *testing.T) {
			for v, want := range map[string]bool{"true": true, "false": false} {
				t.Setenv(name, v)
				c, err := Load()
				if err != nil {
					t.Fatal(err)
				}
				if got := field(c.OIDC); got == nil || *got != want {
					t.Fatalf("%s=%s read as %v", name, v, got)
				}
			}
			t.Setenv(name, "maybe")
			if _, err := Load(); err == nil || !strings.Contains(err.Error(), name) {
				t.Fatalf("invalid value: %v", err)
			}
		})
	}
}

func TestOIDCEnvScopes(t *testing.T) {
	t.Setenv("OPENTODO_OIDC_SCOPES", " openid email groups ")
	c, err := Load()
	if err != nil || c.OIDC.Scopes != "openid email groups" {
		t.Fatalf("scopes = %q %v", c.OIDC.Scopes, err)
	}
	for _, v := range []string{"email profile", "openid,email"} {
		t.Setenv("OPENTODO_OIDC_SCOPES", v)
		if _, err := Load(); err == nil {
			t.Fatalf("scopes %q accepted", v)
		}
	}
}

func TestOIDCEnvClientSecretFile(t *testing.T) {
	dir := t.TempDir()
	file, empty := filepath.Join(dir, "secret"), filepath.Join(dir, "empty")
	for path, body := range map[string]string{file: "from-file\n", empty: "\n"} {
		if err := os.WriteFile(path, []byte(body), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	t.Setenv("OPENTODO_OIDC_CLIENT_SECRET_FILE", file)
	c, err := Load()
	if err != nil || c.OIDC.ClientSecret != "from-file" {
		t.Fatalf("secret from file = %q %v", c.OIDC.ClientSecret, err)
	}
	t.Setenv("OPENTODO_OIDC_CLIENT_SECRET", "inline")
	if _, err := Load(); err == nil || strings.Contains(err.Error(), "inline") {
		t.Fatalf("both secrets: %v", err)
	}
	t.Setenv("OPENTODO_OIDC_CLIENT_SECRET", "")
	for _, f := range []string{empty, filepath.Join(dir, "missing")} {
		t.Setenv("OPENTODO_OIDC_CLIENT_SECRET_FILE", f)
		if _, err := Load(); err == nil {
			t.Fatalf("%s accepted", f)
		}
	}
}
