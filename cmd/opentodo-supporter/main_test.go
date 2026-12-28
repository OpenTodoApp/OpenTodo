package main

import (
	"context"
	"crypto/ed25519"
	"maps"
	"strings"
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/supporter"
)

const userID = "11111111-2222-4333-8444-555555555555"

func environment() map[string]string {
	return map[string]string{
		"SUPPORTER_SIGNING_KEY": "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=", "SUPPORTER_LAUNCH_DAY": "2027-01-15", "SUPPORTER_HELPERS": "ada, grace",
		"SUPPORTER_GITHUB_CLIENT_ID": "id", "SUPPORTER_GITHUB_CLIENT_SECRET": "github-secret", "SUPPORTER_GITHUB_TOKEN": "github-token", "SUPPORTER_COFFEE_TOKEN": "coffee-token",
		"SUPPORTER_SMTP_HOST": "smtp.example.com", "SUPPORTER_SMTP_FROM": "OpenTodo <info@example.com>", "SUPPORTER_SMTP_PASSWORD": "mail-secret", "SUPPORTER_ADDR": "127.0.0.1:0",
	}
}

func start(t *testing.T, env map[string]string, args ...string) (string, error) {
	t.Helper()
	ctx, cancel := context.WithCancel(t.Context())
	cancel() // a service that starts stops at once
	var out strings.Builder
	err := run(ctx, args, func(k string) string { return env[k] }, &out)
	return out.String(), err
}

func TestKeyByHand(t *testing.T) {
	env := environment()
	out, err := start(t, env, "key", "-account", supporter.AccountCode(userID), "-year", "2026", "-stamps", "helper")
	if err != nil {
		t.Fatal(err)
	}
	pub, _ := ed25519.NewKeyFromSeed(make([]byte, 32)).Public().(ed25519.PublicKey)
	b, err := supporter.Verifier{pub}.Check(strings.TrimSpace(out), userID)
	if err != nil || b.Year != 2026 || b.Stamps[0] != "helper" {
		t.Fatalf("%+v %v", b, err)
	}
	for _, args := range [][]string{{"key"}, {"key", "-account", "x"}, {"key", "-account", supporter.AccountCode(userID), "-stamps", "gold"}, {"nonsense"}} {
		if out, err := start(t, env, args...); err == nil {
			t.Errorf("%v accepted: %s", args, out)
		}
	}
}

func TestStartsAndSaysNoSecret(t *testing.T) {
	env := environment()
	out, err := start(t, env)
	if err != nil || !strings.Contains(out, "public key ") {
		t.Fatal(out, err)
	}
	public, err := start(t, env, "public")
	if err != nil || !strings.Contains(out, strings.TrimSpace(public)) {
		t.Fatal(public, err)
	}
	for k, v := range env {
		if (strings.Contains(k, "SECRET") || strings.Contains(k, "TOKEN") || strings.Contains(k, "PASSWORD") || strings.Contains(k, "SIGNING")) && strings.Contains(out, v) {
			t.Errorf("%s is in the output", k)
		}
	}
}

// The service can be put online before a platform is ready.
func TestStartsWithoutAPlatform(t *testing.T) {
	env := map[string]string{"SUPPORTER_SIGNING_KEY": environment()["SUPPORTER_SIGNING_KEY"], "SUPPORTER_ADDR": "127.0.0.1:0"}
	if out, err := start(t, env); err != nil {
		t.Fatal(out, err)
	}
}

func TestBadConfiguration(t *testing.T) {
	for k, v := range map[string]string{
		"SUPPORTER_SIGNING_KEY": "c2hvcnQ=", "SUPPORTER_LAUNCH_DAY": "soon", "SUPPORTER_ORIGIN": "http://supporter.example", "SUPPORTER_SMTP_PORT": "x",
		"SUPPORTER_SMTP_FROM": "nobody", "SUPPORTER_TRUSTED_PROXIES": "nope", "SUPPORTER_COFFEE_TOKEN": "", "SUPPORTER_GITHUB_TOKEN": "",
	} {
		env := maps.Clone(environment())
		env[k] = v
		_, err := start(t, env)
		if err == nil || !strings.Contains(err.Error(), k) {
			t.Errorf("%s=%q: %v", k, v, err)
		}
	}
}
