package httpapi

import (
	"context"
	"maps"
	"net/http"
	"strings"
	gosync "sync"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/audit"
	"github.com/OpenTodoApp/opentodo/internal/mcpoauth"
)

// The token swap and the refresh rotation of MCP OAuth and app sign-in, pinned
// answer by answer: the status, the error code and its wording, the audit
// events and the tokens left behind. The races are staged with SQLite
// triggers, so a swap can be made to lose once, every time, or to a
// revocation.

// grantAnswer is a token route's answer: its status, error code and wording.
type grantAnswer struct {
	status      int
	code, words string
}

// answerOf reads either error shape: RFC 6749 §5.2 for MCP OAuth, the API's
// own for app sign-in.
func answerOf(status int, out map[string]any) grantAnswer {
	if code, ok := out["error"].(string); ok {
		words, _ := out["error_description"].(string)
		return grantAnswer{status, code, words}
	}
	errObj, _ := out["error"].(map[string]any)
	code, _ := errObj["code"].(string)
	words, _ := errObj["message"].(string)
	return grantAnswer{status, code, words}
}

func (e *env) wantAnswer(name string, status int, out map[string]any, want grantAnswer) {
	e.t.Helper()
	if got := answerOf(status, out); got != want {
		e.t.Fatalf("%s: got %+v, want %+v (%v)", name, got, want, out)
	}
}

// auditCounts counts the audit log's events by name.
func (e *env) auditCounts() map[audit.Name]int {
	e.t.Helper()
	list, _, err := audit.New(e.db, nil).List(context.Background(), audit.Filter{Limit: audit.MaxLimit})
	if err != nil {
		e.t.Fatal(err)
	}
	n := map[audit.Name]int{}
	for _, ev := range list {
		n[ev.Name]++
	}
	return n
}

// wantAudit checks the events recorded since before, by name.
func (e *env) wantAudit(name string, before map[audit.Name]int, want map[audit.Name]int) {
	e.t.Helper()
	got := map[audit.Name]int{}
	for k, v := range e.auditCounts() {
		if d := v - before[k]; d != 0 {
			got[k] = d
		}
	}
	if !maps.Equal(got, want) {
		e.t.Fatalf("%s: audit events %v, want %v", name, got, want)
	}
}

func (e *env) exec(query string) {
	e.t.Helper()
	if _, err := e.db.Exec(query); err != nil {
		e.t.Fatalf("%s: %v", query, err)
	}
}

func (e *env) count(query string) int {
	e.t.Helper()
	var n int
	if err := e.db.QueryRow(query).Scan(&n); err != nil {
		e.t.Fatalf("%s: %v", query, err)
	}
	return n
}

// Staged races. The swap of an access token onto a grant is the only write
// that changes the grant's token_id here.

// loseSwapOnce makes the first swap after it lose to a concurrent refresh: the
// grant's token changes between the mint and the swap.
func (e *env) loseSwapOnce(grants, tokenName string) {
	e.exec(`CREATE TABLE swap_lost(n INTEGER)`)
	e.exec(`CREATE TRIGGER lose_swap_once AFTER INSERT ON api_tokens
		WHEN NEW.name LIKE '` + tokenName + `%' AND NOT EXISTS (SELECT 1 FROM swap_lost)
		BEGIN INSERT INTO swap_lost VALUES(1); UPDATE ` + grants + ` SET token_id = 'concurrent'; END`)
}

// loseEverySwap makes every swap lose, counting the attempts in swap_attempts.
func (e *env) loseEverySwap(grants string) {
	e.exec(`CREATE TABLE swap_attempts(n INTEGER)`)
	e.exec(`CREATE TRIGGER lose_every_swap BEFORE UPDATE ON ` + grants + `
		WHEN NEW.token_id <> OLD.token_id
		BEGIN INSERT INTO swap_attempts VALUES(1); SELECT RAISE(IGNORE); END`)
}

// revokeBeforeSwap revokes the grant between the mint and the swap, the way
// the app's revocation does (revoke, a statement on the grants).
func (e *env) revokeBeforeSwap(tokenName, revoke string) {
	e.exec(`CREATE TRIGGER revoke_before_swap AFTER INSERT ON api_tokens
		WHEN NEW.name LIKE '` + tokenName + `%' BEGIN ` + revoke + `; END`)
}

// recordMinted keeps the id of every token named tokenName% in minted, so a
// test can follow a token the response never hands out.
func (e *env) recordMinted(tokenName string) {
	e.exec(`CREATE TABLE minted(id TEXT)`)
	e.exec(`CREATE TRIGGER record_minted AFTER INSERT ON api_tokens
		WHEN NEW.name LIKE '` + tokenName + `%' BEGIN INSERT INTO minted VALUES(NEW.id); END`)
}

// wantMintedGone checks that every token recorded by recordMinted was deleted,
// so none of them authenticates.
func (e *env) wantMintedGone(name string) {
	e.t.Helper()
	if e.count(`SELECT COUNT(*) FROM minted`) == 0 {
		e.t.Fatalf("%s: no token was minted", name)
	}
	if n := e.count(`SELECT COUNT(*) FROM api_tokens WHERE id IN (SELECT id FROM minted)`); n != 0 {
		e.t.Fatalf("%s: %d minted tokens were kept", name, n)
	}
}

// reuseBeforeRotate stages another request exchanging the refresh token between
// the lookup and the rotation: the rotation's UPDATE of refresh_hash changes
// nothing, so rotate answers ErrReused. rotate rolls its transaction back
// then, so the trigger leaves no marker; the reused answer is its only trace.
func (e *env) reuseBeforeRotate(grants string) {
	e.exec(`CREATE TRIGGER reuse_before_rotate BEFORE UPDATE OF refresh_hash ON ` + grants + `
		BEGIN SELECT RAISE(IGNORE); END`)
}

const (
	mcpTokens = `SELECT COUNT(*) FROM api_tokens WHERE name LIKE 'MCP: %'`
	appTokens = `SELECT COUNT(*) FROM api_tokens WHERE name LIKE 'OpenTodo app%'`
)

var (
	mcpReused   = grantAnswer{400, "invalid_grant", "the refresh token was already used; authorize again"}
	mcpGone     = grantAnswer{400, "invalid_grant", "the grant was revoked or has expired; authorize again"}
	mcpUnknown  = grantAnswer{400, "invalid_grant", "the refresh token is unknown"}
	mcpSwapLost = grantAnswer{400, "invalid_grant", "the grant was revoked or changed while this request ran; authorize again"}
	appReused   = grantAnswer{400, "invalid_grant", "the refresh token was already used; sign in again"}
	appGone     = grantAnswer{400, "invalid_grant", "the refresh token is unknown, revoked or was already used; sign in again"}
	appExpired  = grantAnswer{400, "invalid_grant", "the refresh token has expired; sign in again"}
	appSwapLost = grantAnswer{400, "invalid_grant", "the sign-in was revoked while this request ran; sign in again"}
)

// wantTokens checks a successful token response: the shape of RFC 6749 §5.1,
// a fresh `ot_` access token that works, and the refresh token's rotation.
func (e *env) wantTokens(name string, status int, out map[string]any, scope, sent string, rotates bool, works func(string) bool) (string, string) {
	e.t.Helper()
	access, _ := out["access_token"].(string)
	refresh, _ := out["refresh_token"].(string)
	if status != 200 || out["token_type"] != "Bearer" || out["expires_in"] != float64(mcpoauth.AccessTTL/time.Second) || out["scope"] != scope ||
		!strings.HasPrefix(access, "ot_") || refresh == "" || (refresh != sent) != rotates {
		e.t.Fatalf("%s: %d %v", name, status, out)
	}
	if !works(access) {
		e.t.Fatalf("%s: the new access token is refused", name)
	}
	return access, refresh
}

func TestMCPOAuthRefreshAnswers(t *testing.T) {
	setup := func(t *testing.T) (*env, string, string, string) {
		e := ownerEnv(t)
		e.enableMCP(true)
		id, secret := e.createRotatingClient("Desk app")
		_, refresh := e.connectRotating(id, secret)
		return e, id, secret, refresh
	}
	works := func(e *env) func(string) bool { return func(a string) bool { return e.mcpPing(a) == 200 } }

	t.Run("replay of a rotated token", func(t *testing.T) {
		e, id, secret, first := setup(t)
		status, out := e.refreshOAuth(id, secret, first)
		access, second := e.wantTokens("refresh", status, out, "read", first, true, works(e))
		before := e.auditCounts()
		status, out = e.refreshOAuth(id, secret, first)
		e.wantAnswer("replay", status, out, mcpReused)
		e.wantAudit("replay", before, map[audit.Name]int{audit.MCPOAuthRefreshReusedName: 1, audit.TokenRevokedName: 1})
		if e.mcpPing(access) != 401 || e.count(mcpTokens) != 0 {
			t.Fatal("the replay left a working access token")
		}
		before = e.auditCounts()
		status, out = e.refreshOAuth(id, secret, first)
		e.wantAnswer("second replay", status, out, mcpReused)
		status, out = e.refreshOAuth(id, secret, second)
		e.wantAnswer("newest token of a revoked grant", status, out, mcpGone)
		e.wantAudit("after the revocation", before, map[audit.Name]int{})
	})

	t.Run("reuse between lookup and rotate", func(t *testing.T) {
		e, id, secret, refresh := setup(t)
		e.reuseBeforeRotate("mcp_oauth_grant")
		before := e.auditCounts()
		status, out := e.refreshOAuth(id, secret, refresh)
		e.wantAnswer("raced", status, out, mcpReused)
		e.wantAudit("raced", before, map[audit.Name]int{audit.MCPOAuthRefreshReusedName: 1, audit.TokenRevokedName: 1})
		if e.count(`SELECT COUNT(*) FROM mcp_oauth_grant WHERE revoked_at > 0 AND token_id = ''`) != 1 || e.count(mcpTokens) != 0 {
			t.Fatal("the grant was not revoked")
		}
	})

	t.Run("unknown token", func(t *testing.T) {
		e, id, secret, _ := setup(t)
		status, out := e.refreshOAuth(id, secret, "unknown")
		e.wantAnswer("unknown", status, out, mcpUnknown)
	})

	t.Run("expired grant", func(t *testing.T) {
		e, id, secret, refresh := setup(t)
		e.now.Freeze(time.Now().Add(mcpoauth.RefreshTTL + time.Minute))
		before := e.auditCounts()
		status, out := e.refreshOAuth(id, secret, refresh)
		e.wantAnswer("expired", status, out, mcpGone)
		e.wantAudit("expired", before, map[audit.Name]int{})
	})

	t.Run("revoked grant", func(t *testing.T) {
		e, id, secret, refresh := setup(t)
		if status, _ := e.oauthForm(mcpRevokePath, map[string][]string{"token": {refresh}, "client_id": {id}, "client_secret": {secret}}); status != 200 {
			t.Fatalf("revoke: %d", status)
		}
		before := e.auditCounts()
		status, out := e.refreshOAuth(id, secret, refresh)
		e.wantAnswer("revoked", status, out, mcpGone)
		e.wantAudit("revoked", before, map[audit.Name]int{})
	})

	t.Run("swap lost once is retried", func(t *testing.T) {
		e, id, secret, refresh := setup(t)
		e.loseSwapOnce("mcp_oauth_grant", "MCP: ")
		status, out := e.refreshOAuth(id, secret, refresh)
		e.wantTokens("refresh", status, out, "read", refresh, true, works(e))
		if n := e.count(`SELECT COUNT(*) FROM swap_lost`); n != 1 {
			t.Fatalf("the race was staged %d times", n)
		}
		// The grant's original token was replaced by the staged one, so the new
		// token and the original one remain; the staged id is not a real token.
		if n := e.count(mcpTokens); n != 2 {
			t.Fatalf("%d MCP tokens, want 2", n)
		}
	})

	t.Run("swap attempts run out", func(t *testing.T) {
		e, id, secret, refresh := setup(t)
		held := e.count(mcpTokens)
		e.loseEverySwap("mcp_oauth_grant")
		before := e.auditCounts()
		status, out := e.refreshOAuth(id, secret, refresh)
		e.wantAnswer("exhausted", status, out, mcpSwapLost)
		if n := e.count(`SELECT COUNT(*) FROM swap_attempts`); n != oauthSwapAttempts {
			t.Fatalf("%d swap attempts, want %d", n, oauthSwapAttempts)
		}
		if n := e.count(mcpTokens); n != held {
			t.Fatalf("%d MCP tokens, want %d: the minted token was kept", n, held)
		}
		e.wantAudit("exhausted", before, map[audit.Name]int{audit.TokenCreatedName: 1, audit.TokenRevokedName: 1})
	})

	t.Run("grant revoked during the swap", func(t *testing.T) {
		e, id, secret, refresh := setup(t)
		held := e.count(mcpTokens)
		e.revokeBeforeSwap("MCP: ", `UPDATE mcp_oauth_grant SET revoked_at = 1`)
		before := e.auditCounts()
		status, out := e.refreshOAuth(id, secret, refresh)
		e.wantAnswer("revoked during the swap", status, out, mcpSwapLost)
		if n := e.count(mcpTokens); n != held {
			t.Fatalf("%d MCP tokens, want %d: the minted token was kept", n, held)
		}
		e.wantAudit("revoked during the swap", before, map[audit.Name]int{audit.TokenCreatedName: 1, audit.TokenRevokedName: 1})
	})

	t.Run("grant deleted during the swap", func(t *testing.T) {
		e, id, secret, refresh := setup(t)
		held := e.count(mcpTokens)
		e.recordMinted("MCP: ")
		e.revokeBeforeSwap("MCP: ", `DELETE FROM mcp_oauth_grant`)
		before := e.auditCounts()
		status, out := e.refreshOAuth(id, secret, refresh)
		e.wantAnswer("deleted during the swap", status, out, mcpSwapLost)
		e.wantMintedGone("deleted during the swap")
		if n := e.count(mcpTokens); n != held {
			t.Fatalf("%d MCP tokens, want %d", n, held)
		}
		e.wantAudit("deleted during the swap", before, map[audit.Name]int{audit.TokenCreatedName: 1, audit.TokenRevokedName: 1})
	})
}

func TestAppRefreshAnswers(t *testing.T) {
	works := func(e *env) func(string) bool {
		return func(a string) bool { status, _ := e.asApp(a, "GET", "/api/v1/me", nil); return status == 200 }
	}

	t.Run("replay of a rotated token", func(t *testing.T) {
		e := ownerEnv(t)
		_, first := e.appSignIn("iPhone")
		status, out := e.appRefresh(first)
		access, second := e.wantTokens("refresh", status, out, mcpoauth.ScopeApp, first, true, works(e))
		before := e.auditCounts()
		status, out = e.appRefresh(first)
		e.wantAnswer("replay", status, out, appGone)
		e.wantAudit("replay", before, map[audit.Name]int{audit.MCPOAuthRefreshReusedName: 1, audit.TokenRevokedName: 1})
		if works(e)(access) || e.count(appTokens) != 0 {
			t.Fatal("the replay left a working access token")
		}
		before = e.auditCounts()
		status, out = e.appRefresh(first)
		e.wantAnswer("second replay", status, out, appGone)
		status, out = e.appRefresh(second)
		e.wantAnswer("newest token of a revoked grant", status, out, appGone)
		e.wantAudit("after the revocation", before, map[audit.Name]int{})
	})

	t.Run("reuse between lookup and rotate", func(t *testing.T) {
		e := ownerEnv(t)
		_, refresh := e.appSignIn("iPhone")
		e.reuseBeforeRotate("app_sign_in_grant")
		before := e.auditCounts()
		status, out := e.appRefresh(refresh)
		e.wantAnswer("raced", status, out, appReused)
		e.wantAudit("raced", before, map[audit.Name]int{audit.MCPOAuthRefreshReusedName: 1, audit.TokenRevokedName: 1})
		if e.count(`SELECT COUNT(*) FROM app_sign_in_grant`) != 0 || e.count(appTokens) != 0 {
			t.Fatal("the grant was not revoked")
		}
	})

	t.Run("unknown token", func(t *testing.T) {
		e := ownerEnv(t)
		status, out := e.appRefresh("unknown")
		e.wantAnswer("unknown", status, out, appGone)
	})

	t.Run("expired grant", func(t *testing.T) {
		e := ownerEnv(t)
		_, refresh := e.appSignIn("iPhone")
		e.now.Freeze(time.Now().Add(mcpoauth.RefreshTTL + time.Minute))
		before := e.auditCounts()
		status, out := e.appRefresh(refresh)
		e.wantAnswer("expired", status, out, appExpired)
		e.wantAudit("expired", before, map[audit.Name]int{})
	})

	t.Run("revoked grant", func(t *testing.T) {
		e := ownerEnv(t)
		_, refresh := e.appSignIn("iPhone")
		var id string
		if err := e.db.QueryRow(`SELECT id FROM app_sign_in_grant`).Scan(&id); err != nil {
			t.Fatal(err)
		}
		if resp, _ := e.do("DELETE", appSessionsPath+"/"+id, nil); resp.StatusCode != http.StatusNoContent {
			t.Fatalf("sign the app out: %d", resp.StatusCode)
		}
		before := e.auditCounts()
		status, out := e.appRefresh(refresh)
		e.wantAnswer("revoked", status, out, appGone)
		e.wantAudit("revoked", before, map[audit.Name]int{})
	})

	t.Run("swap lost once is retried", func(t *testing.T) {
		e := ownerEnv(t)
		_, refresh := e.appSignIn("iPhone")
		e.loseSwapOnce("app_sign_in_grant", "OpenTodo app")
		status, out := e.appRefresh(refresh)
		e.wantTokens("refresh", status, out, mcpoauth.ScopeApp, refresh, true, works(e))
		if n := e.count(`SELECT COUNT(*) FROM swap_lost`); n != 1 {
			t.Fatalf("the race was staged %d times", n)
		}
		if n := e.count(appTokens); n != 2 {
			t.Fatalf("%d app tokens, want 2", n)
		}
	})

	t.Run("swap attempts run out", func(t *testing.T) {
		e := ownerEnv(t)
		_, refresh := e.appSignIn("iPhone")
		held := e.count(appTokens)
		e.loseEverySwap("app_sign_in_grant")
		before := e.auditCounts()
		status, out := e.appRefresh(refresh)
		e.wantAnswer("exhausted", status, out, appSwapLost)
		if n := e.count(`SELECT COUNT(*) FROM swap_attempts`); n != oauthSwapAttempts {
			t.Fatalf("%d swap attempts, want %d", n, oauthSwapAttempts)
		}
		if n := e.count(appTokens); n != held {
			t.Fatalf("%d app tokens, want %d: the minted token was kept", n, held)
		}
		e.wantAudit("exhausted", before, map[audit.Name]int{audit.TokenCreatedName: 1, audit.TokenRevokedName: 1})
	})

	t.Run("grant revoked during the swap", func(t *testing.T) {
		e := ownerEnv(t)
		_, refresh := e.appSignIn("iPhone")
		held := e.count(appTokens)
		e.recordMinted("OpenTodo app")
		e.revokeBeforeSwap("OpenTodo app", `DELETE FROM app_sign_in_grant`)
		before := e.auditCounts()
		status, out := e.appRefresh(refresh)
		e.wantAnswer("revoked during the swap", status, out, appSwapLost)
		if e.count(`SELECT COUNT(*) FROM app_sign_in_grant`) != 0 {
			t.Fatal("the grant came back")
		}
		e.wantMintedGone("revoked during the swap")
		if n := e.count(appTokens); n != held {
			t.Fatalf("%d app tokens, want %d", n, held)
		}
		e.wantAudit("revoked during the swap", before, map[audit.Name]int{audit.TokenCreatedName: 1, audit.TokenRevokedName: 1})
	})

	// Concurrent refreshes with one token are a reuse: at most one gets
	// tokens, every other is refused, the grant is revoked once, and no access
	// token handed out still works.
	t.Run("concurrent refresh", func(t *testing.T) {
		e := ownerEnv(t)
		_, refresh := e.appSignIn("iPhone")
		before := e.auditCounts()
		var wg gosync.WaitGroup
		var mu gosync.Mutex
		var issued []string
		var refused []grantAnswer
		for range 6 {
			wg.Go(func() {
				status, out := e.appRefresh(refresh)
				mu.Lock()
				defer mu.Unlock()
				if status == 200 {
					issued = append(issued, out["access_token"].(string), out["refresh_token"].(string))
					return
				}
				refused = append(refused, answerOf(status, out))
			})
		}
		wg.Wait()
		if len(issued) > 2 {
			t.Fatalf("%d concurrent refreshes with one token succeeded", len(issued)/2)
		}
		for _, a := range refused {
			if a != appGone && a != appReused && a != appSwapLost {
				t.Fatalf("refused with %+v", a)
			}
		}
		if n := e.auditCounts()[audit.MCPOAuthRefreshReusedName] - before[audit.MCPOAuthRefreshReusedName]; n != 1 {
			t.Fatalf("%d refresh_reused events, want 1", n)
		}
		for i := 0; i < len(issued); i += 2 {
			if works(e)(issued[i]) {
				t.Fatal("an access token of the reused grant still works")
			}
			status, out := e.appRefresh(issued[i+1])
			e.wantAnswer("the winner's refresh token", status, out, appGone)
		}
	})
}
