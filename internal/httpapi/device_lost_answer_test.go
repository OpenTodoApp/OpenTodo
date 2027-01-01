package httpapi

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http/httptest"
	gosync "sync"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/audit"
	"github.com/OpenTodoApp/opentodo/internal/mcpoauth"
)

// A device that loses the answer with its tokens stays signed in
// (device-lost-answer). An answer counts as received when its access token is
// first used, when its refresh token is exchanged, or five minutes after the
// exchange or collection it belongs to. None of these tests waits for real time.

// grants is how many devices the server holds a grant for.
func (e *env) grants() int {
	e.t.Helper()
	return e.count(`SELECT COUNT(*) FROM device_sign_in_grant`)
}

// works reports whether the access token is accepted, which is also its first use.
func (e *env) works(access string) bool {
	e.t.Helper()
	status, _ := e.asDevice(access, "GET", "/api/v1/me", nil)
	return status == 200
}

// refreshed exchanges a refresh token that must be answered.
func (e *env) refreshed(refresh string) (access, next string) {
	e.t.Helper()
	status, out := e.deviceRefresh(refresh)
	if status != 200 {
		e.t.Fatalf("refresh: %d %v", status, out)
	}
	return out["access_token"].(string), out["refresh_token"].(string)
}

// approvedDevice starts a sign-in as "Kitchen" and has the person approve it.
func (e *env) approvedDevice() string {
	e.t.Helper()
	e.now.Freeze(time.Now())
	code, userCode := e.deviceStarted("Kitchen", "full")
	if status, out := e.deviceApprove(userCode, true, nil); status != 204 {
		e.t.Fatalf("approve: %d %v", status, out)
	}
	return code
}

// collected polls an approved device code that must be answered.
func (e *env) collected(code string) (access, refresh string) {
	e.t.Helper()
	status, out := e.devicePoll(code)
	if status != 200 {
		e.t.Fatalf("collect: %d %v", status, out)
	}
	return out["access_token"].(string), out["refresh_token"].(string)
}

// sentOn sends a request to the token route on a connection that lasts as long
// as ctx, and returns once the server is done with it.
func (e *env) sentOn(ctx context.Context, body map[string]any) (int, map[string]any) {
	e.t.Helper()
	raw, err := json.Marshal(body)
	if err != nil {
		e.t.Fatal(err)
	}
	req := httptest.NewRequestWithContext(ctx, "POST", deviceTokenPath, bytes.NewReader(raw))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	e.server.handleDeviceToken(rec, req)
	var out map[string]any
	_ = json.Unmarshal(rec.Body.Bytes(), &out)
	return rec.Code, out
}

// The device never receives the answer to a refresh and sends the old token
// again: it gets a new pair and stays signed in, and the pair that was lost
// stops working.
func TestLostAnswerToARefresh(t *testing.T) {
	t.Run("the device stays signed in", func(t *testing.T) {
		e := ownerEnv(t)
		access, first := e.deviceSignIn("Kitchen", "full")
		if !e.works(access) {
			t.Fatal("setup")
		}
		lost, lostRefresh := e.refreshed(first)
		again, next := e.refreshed(first)
		if again == lost || next == lostRefresh {
			t.Fatal("the second answer repeats the first")
		}
		if e.works(lost) || e.grants() != 1 || len(e.appSessions()) != 1 {
			t.Fatalf("the lost access token works, or %d grants and %d devices listed", e.grants(), len(e.appSessions()))
		}
		// The answer to that one is lost as well: the new access token was not used.
		third, _ := e.refreshed(first)
		if e.works(again) || !e.works(third) {
			t.Fatal("a third try does not replace the second answer")
		}
		if got := e.events(audit.MCPOAuthRefreshReusedName); len(got) != 0 {
			t.Fatalf("refresh_reused events: %+v", got)
		}
	})
	t.Run("the lost refresh token counts as reused", func(t *testing.T) {
		e := ownerEnv(t)
		_, first := e.deviceSignIn("Kitchen", "full")
		_, lostRefresh := e.refreshed(first)
		access, _ := e.refreshed(first)
		if !e.works(access) {
			t.Fatal("setup")
		}
		status, out := e.deviceRefresh(lostRefresh)
		e.deviceExpect("the refresh token of the lost answer", status, out, 400, "invalid_grant")
		if e.works(access) || e.grants() != 0 {
			t.Fatal("the grant goes on")
		}
		if got := e.events(audit.MCPOAuthRefreshReusedName); len(got) != 1 {
			t.Fatalf("refresh_reused events: %+v", got)
		}
	})
	t.Run("the device hangs up after the exchange", func(t *testing.T) {
		e := ownerEnv(t)
		_, first := e.deviceSignIn("Kitchen", "full")
		ctx, hangUp := context.WithCancel(context.Background())
		// The handler reads the time once the refresh token is exchanged, for
		// the expiry of the access token it is about to make.
		clock := e.server.clock
		e.server.clock = func() time.Time { hangUp(); return clock() }
		status, out := e.sentOn(ctx, map[string]any{"grant_type": "refresh_token", "refresh_token": first})
		e.server.clock = clock
		if status != 200 || ctx.Err() == nil {
			t.Fatalf("an exchange whose client left half way: %d %v", status, out)
		}
		access, _ := e.refreshed(first)
		if !e.works(access) || e.grants() != 1 {
			t.Fatal("the device is not signed in after trying again")
		}
	})
}

// A device gives up waiting while the database is busy and sends its refresh
// token again. The request it left changes nothing any more, so it cannot
// replace the answer the device received meanwhile.
func TestLostAnswerToARequestTheDeviceLeft(t *testing.T) {
	e := ownerEnv(t)
	_, first := e.deviceSignIn("Kitchen", "full")
	busy, err := e.db.Begin() // holds the only connection that writes
	if err != nil {
		t.Fatal(err)
	}
	defer busy.Rollback()
	ctx, hangUp := context.WithCancel(context.Background())
	left := make(chan int, 1)
	go func() {
		status, _ := e.sentOn(ctx, map[string]any{"grant_type": "refresh_token", "refresh_token": first})
		left <- status
	}()
	hangUp()
	select {
	case status := <-left:
		if status == 200 {
			t.Fatal("the request the device left was answered")
		}
	case <-time.After(10 * time.Second):
		t.Fatal("the request the device left still waits for the database")
	}
	if err := busy.Rollback(); err != nil {
		t.Fatal(err)
	}
	if n := e.count(`SELECT COUNT(*) FROM device_sign_in_refresh_used`); n != 0 {
		t.Fatalf("the request the device left exchanged the token: %d used", n)
	}
	access, next := e.refreshed(first)
	if !e.works(access) {
		t.Fatal("the device's new access token is refused")
	}
	e.refreshed(next)
}

// The answer to the first poll after the approval is lost: the next poll gets
// tokens of the same grant, and the device is listed once.
func TestLostAnswerToTheFirstPoll(t *testing.T) {
	t.Run("the device collects again", func(t *testing.T) {
		e := ownerEnv(t)
		code := e.approvedDevice()
		lost, lostRefresh := e.collected(code)
		access, refresh := e.collected(code)
		if access == lost || refresh == lostRefresh {
			t.Fatal("the second answer repeats the first")
		}
		if e.works(lost) || !e.works(access) {
			t.Fatal("the lost access token works, or the new one does not")
		}
		if e.grants() != 1 || len(e.appSessions()) != 1 {
			t.Fatalf("%d grants, %d devices listed", e.grants(), len(e.appSessions()))
		}
		// The refresh token that was lost is a reuse, as for a refresh.
		status, out := e.deviceRefresh(lostRefresh)
		e.deviceExpect("the refresh token of the lost answer", status, out, 400, "invalid_grant")
		if e.works(access) || e.grants() != 0 {
			t.Fatal("the grant goes on")
		}
	})
	t.Run("a device that hangs up", func(t *testing.T) {
		e := ownerEnv(t)
		code := e.approvedDevice()
		e.now.Advance(deviceInterval + time.Second)
		gone, hangUp := context.WithCancel(context.Background())
		hangUp()
		status, out := e.sentOn(gone, map[string]any{"grant_type": deviceGrantType, "device_code": code})
		if status != 200 {
			t.Fatalf("a request whose client left: %d %v", status, out)
		}
		access, _ := e.collected(code)
		if !e.works(access) || e.grants() != 1 || len(e.appSessions()) != 1 {
			t.Fatalf("%d grants, %d devices listed", e.grants(), len(e.appSessions()))
		}
	})
	t.Run("a poll while the tokens are made", func(t *testing.T) {
		e := ownerEnv(t)
		code := e.approvedDevice()
		e.now.Advance(deviceInterval + time.Second)
		clock, reads := e.server.clock, 0
		var during pollResult
		e.server.clock = func() time.Time {
			// Read for the poll, then for the expiry of the new access token,
			// when the grant exists already.
			if reads++; reads == 2 {
				during, _, _ = e.server.devices.poll(clock().Add(deviceSlowDownMax), deviceCodeHash(code))
			}
			return clock()
		}
		status, out := e.sentOn(context.Background(), map[string]any{"grant_type": deviceGrantType, "device_code": code})
		e.server.clock = clock
		if status != 200 || reads != 2 || during != pollSlowDown || e.grants() != 1 {
			t.Fatalf("%d %v, %d readings of the clock, the other poll = %v", status, out, reads, during)
		}
	})
	t.Run("a collected sign-in is not pending", func(t *testing.T) {
		e := ownerEnv(t)
		code := e.approvedDevice()
		e.collected(code)
		if n := e.server.devices.size(); n != 0 {
			t.Fatalf("%d sign-ins pending after the tokens were collected", n)
		}
	})
}

// Asking again gives no more access than the person gave: the scope and the
// workspaces stay, for the device code and for the refresh token.
func TestLostAnswerKeepsTheLimits(t *testing.T) {
	e := ownerEnv(t)
	e.now.Freeze(time.Now())
	home := e.deviceWorkspace("Home")
	e.deviceWorkspace("Garage")
	code, userCode := e.deviceAsks(map[string]any{"device": "Kitchen", "scope": "full"})
	if s, out := e.deviceAnswers(map[string]any{"code": userCode, "scope": "read", "workspaces": []string{home}}); s != 204 {
		t.Fatalf("approve: %d %v", s, out)
	}
	limited := func(step string, tokens map[string]any) {
		t.Helper()
		if tokens["scope"] != "read" {
			t.Fatalf("%s: the scope is %v", step, tokens["scope"])
		}
		e.deviceReaches(step, tokens, home)
	}
	e.deviceCollected(code) // lost
	again := e.deviceCollected(code)
	limited("the second poll", again)
	sent := again["refresh_token"].(string)
	e.refreshed(sent) // lost
	status, out := e.deviceRefresh(sent)
	if status != 200 {
		t.Fatalf("the second refresh: %d %v", status, out)
	}
	limited("the second refresh", out)
}

// Who holds a copied refresh token gains nothing that the next request of the
// device does not end.
func TestLostAnswerCopiedRefreshToken(t *testing.T) {
	t.Run("sent after the device used its new access token", func(t *testing.T) {
		e := ownerEnv(t)
		_, copied := e.deviceSignIn("Kitchen", "full")
		access, _ := e.refreshed(copied)
		if !e.works(access) {
			t.Fatal("the device's new access token is refused")
		}
		status, out := e.deviceRefresh(copied)
		e.deviceExpect("the copy", status, out, 400, "invalid_grant")
		if e.works(access) || e.grants() != 0 {
			t.Fatal("the grant goes on")
		}
	})
	t.Run("exchanged and used before the device sends it", func(t *testing.T) {
		e := ownerEnv(t)
		_, copied := e.deviceSignIn("Kitchen", "full")
		stolen, _ := e.refreshed(copied)
		if !e.works(stolen) {
			t.Fatal("setup")
		}
		status, out := e.deviceRefresh(copied)
		e.deviceExpect("the device", status, out, 400, "invalid_grant")
		if e.works(stolen) || e.grants() != 0 {
			t.Fatal("the grant goes on")
		}
	})
	t.Run("exchanged but not used before the device sends it", func(t *testing.T) {
		e := ownerEnv(t)
		_, copied := e.deviceSignIn("Kitchen", "full")
		stolen, stolenRefresh := e.refreshed(copied)
		access, _ := e.refreshed(copied)
		if e.works(stolen) || !e.works(access) {
			t.Fatal("the replaced access token works, or the device's does not")
		}
		status, out := e.deviceRefresh(stolenRefresh)
		e.deviceExpect("the replaced refresh token", status, out, 400, "invalid_grant")
		if e.works(access) || e.grants() != 0 {
			t.Fatal("the grant goes on")
		}
	})
	t.Run("sent between the device's refresh and its first request", func(t *testing.T) {
		e := ownerEnv(t)
		_, copied := e.deviceSignIn("Kitchen", "full")
		access, refresh := e.refreshed(copied)
		stolen, _ := e.refreshed(copied)
		if e.works(access) || !e.works(stolen) {
			t.Fatal("setup")
		}
		status, out := e.deviceRefresh(refresh) // what a device does on a 401
		e.deviceExpect("the device", status, out, 400, "invalid_grant")
		if e.works(stolen) || e.grants() != 0 {
			t.Fatal("the copy goes on")
		}
	})
}

// An old refresh token ends the grant once the answer counts as received, two
// exchanges later and more than five minutes later; shortly before that it still
// gets tokens. The device code then gets none, and the grant stays.
func TestLostAnswerEnds(t *testing.T) {
	t.Run("two exchanges back", func(t *testing.T) {
		e := ownerEnv(t)
		_, first := e.deviceSignIn("Kitchen", "full")
		_, second := e.refreshed(first)
		e.refreshed(second)
		status, out := e.deviceRefresh(first)
		e.deviceExpect("two exchanges back", status, out, 400, "invalid_grant")
		if e.grants() != 0 {
			t.Fatal("the grant goes on")
		}
	})
	for _, c := range []struct {
		after time.Duration
		want  int
	}{{4 * time.Minute, 200}, {6 * time.Minute, 400}} {
		t.Run("a refresh token after "+c.after.String(), func(t *testing.T) {
			e := ownerEnv(t)
			_, first := e.deviceSignIn("Kitchen", "full")
			e.refreshed(first)
			e.now.Advance(c.after)
			status, out := e.deviceRefresh(first)
			if status != c.want {
				t.Fatalf("%d %v, want %d", status, out, c.want)
			}
			if c.want == 400 && e.grants() != 0 {
				t.Fatal("the grant goes on")
			}
		})
		t.Run("the device code after "+c.after.String(), func(t *testing.T) {
			e := ownerEnv(t)
			code := e.approvedDevice()
			e.collected(code)
			e.now.Advance(c.after)
			status, out := e.devicePoll(code)
			if status != c.want {
				t.Fatalf("%d %v, want %d", status, out, c.want)
			}
			if e.grants() != 1 {
				t.Fatal("the grant ended")
			}
		})
	}
}

// The device code is no way back in: not after the device used its tokens, not
// after the person ended the device.
func TestLostAnswerDeviceCode(t *testing.T) {
	ended := map[string]func(e *env){
		"the device was ended in Settings": func(e *env) {
			var id string
			if err := e.db.QueryRow(`SELECT id FROM device_sign_in_grant`).Scan(&id); err != nil {
				e.t.Fatal(err)
			}
			if resp, out := e.do("DELETE", "/api/v1/me/apps/"+id, nil); resp.StatusCode != 204 {
				e.t.Fatalf("end the device: %d %v", resp.StatusCode, out)
			}
		},
		"the person signed out everywhere": func(e *env) {
			resp, out := e.do("POST", "/api/v1/me/sign-out-everywhere", nil)
			e.mustStatus(resp, 204, out)
		},
		"the password was changed": func(e *env) {
			resp, out := e.do("POST", "/api/v1/me/password", map[string]string{"currentPassword": "correct horse battery", "newPassword": "another long passphrase"})
			requireStatus(e.t, "password change", resp, 204, out)
		},
	}
	t.Run("after the first request", func(t *testing.T) {
		e := ownerEnv(t)
		code := e.approvedDevice()
		access, _ := e.collected(code)
		if !e.works(access) {
			t.Fatal("setup")
		}
		status, out := e.devicePoll(code)
		e.deviceExpect("the code", status, out, 400, "invalid_grant")
		if out["access_token"] != nil || !e.works(access) || e.grants() != 1 {
			t.Fatal("the device was signed out or given more tokens")
		}
	})
	for name, end := range ended {
		t.Run("after "+name, func(t *testing.T) {
			e := ownerEnv(t)
			code := e.approvedDevice()
			e.collected(code)
			end(e)
			status, out := e.devicePoll(code)
			e.deviceExpect("the code", status, out, 400, "invalid_grant")
			if out["access_token"] != nil || e.grants() != 0 {
				t.Fatal("the device is back")
			}
		})
	}
}

// An exchange whose access token was never attached, for instance because the
// server stopped before it did, was not received: the old token is answered
// again, whether or not the device used the access token it had before.
func TestLostAnswerWithoutAnAccessToken(t *testing.T) {
	t.Run("a refresh", func(t *testing.T) {
		e := ownerEnv(t)
		access, first := e.deviceSignIn("Kitchen", "full")
		if !e.works(access) {
			t.Fatal("setup")
		}
		e.loseEverySwap("device_sign_in_grant")
		if status, out := e.deviceRefresh(first); status != 400 {
			t.Fatalf("the refresh whose swap failed: %d %v", status, out)
		}
		e.exec(`DROP TRIGGER lose_every_swap`)
		next, _ := e.refreshed(first)
		if !e.works(next) || e.works(access) || e.grants() != 1 {
			t.Fatal("the device is not signed in with the new pair")
		}
	})
	t.Run("a refresh sent again", func(t *testing.T) {
		e := ownerEnv(t)
		_, first := e.deviceSignIn("Kitchen", "full")
		lost, _ := e.refreshed(first)
		e.loseEverySwap("device_sign_in_grant")
		if status, out := e.deviceRefresh(first); status != 400 {
			t.Fatalf("the refresh whose swap failed: %d %v", status, out)
		}
		if e.works(lost) {
			t.Fatal("the access token of the lost answer outlived its refresh token")
		}
		e.exec(`DROP TRIGGER lose_every_swap`)
		next, _ := e.refreshed(first)
		if !e.works(next) || e.grants() != 1 {
			t.Fatal("the device is not signed in with the new pair")
		}
	})
	t.Run("the first poll", func(t *testing.T) {
		e := ownerEnv(t)
		code := e.approvedDevice()
		e.loseEverySwap("device_sign_in_grant")
		if status, out := e.devicePoll(code); status != 400 {
			t.Fatalf("the poll whose swap failed: %d %v", status, out)
		}
		e.exec(`DROP TRIGGER lose_every_swap`)
		access, _ := e.collected(code)
		if !e.works(access) || e.grants() != 1 || len(e.appSessions()) != 1 {
			t.Fatalf("%d grants, %d devices listed", e.grants(), len(e.appSessions()))
		}
	})
}

// A refresh token that a version without the column exchanged is never
// answered again.
func TestLostAnswerWithoutASuccessor(t *testing.T) {
	e := ownerEnv(t)
	_, first := e.deviceSignIn("Kitchen", "full")
	access, _ := e.refreshed(first)
	e.exec(`UPDATE device_sign_in_refresh_used SET successor = ''`)
	status, out := e.deviceRefresh(first)
	e.deviceExpect("a row from before", status, out, 400, "invalid_grant")
	if e.works(access) || e.grants() != 0 {
		t.Fatal("the grant goes on")
	}
}

// Signing out with the token of a lost answer ends the grant, whether the
// answer was replaced or not.
func TestLostAnswerSignOut(t *testing.T) {
	e := ownerEnv(t)
	_, first := e.deviceSignIn("Kitchen", "full")
	e.refreshed(first)
	access, _ := e.refreshed(first)
	if s, out := e.deviceSignOut(first); s != 204 || out != nil {
		t.Fatalf("sign-out with the token of a lost answer: %d %v", s, out)
	}
	if e.works(access) || e.grants() != 0 || len(e.appSessions()) != 0 {
		t.Fatal("the device is still signed in")
	}
}

// Refreshes with one token at the same moment, as when a device tries again
// while the server still works: each is answered, and exactly one answer holds,
// with both of its tokens.
func TestLostAnswerParallelRefreshes(t *testing.T) {
	for _, n := range []int{2, 8} {
		for range 5 {
			e := ownerEnv(t)
			_, first := e.deviceSignIn("Kitchen", "full")
			answers := make([]map[string]any, n)
			var wg gosync.WaitGroup
			for i := range answers {
				c := e.bearerClient()
				wg.Go(func() {
					_, answers[i] = c.do("POST", deviceTokenPath, map[string]any{"grant_type": "refresh_token", "refresh_token": first})
				})
			}
			wg.Wait()
			holds := ""
			for _, out := range answers {
				access, _ := out["access_token"].(string)
				refresh, _ := out["refresh_token"].(string)
				if access == "" || refresh == "" {
					t.Fatalf("%d at once: one was refused: %v", n, out)
				}
				current := e.count(`SELECT COUNT(*) FROM device_sign_in_grant WHERE refresh_hash = '`+mcpoauth.HashSecret(refresh)+`'`) == 1
				if e.works(access) != current {
					t.Fatalf("%d at once: of one answer, only the access token or only the refresh token holds", n)
				}
				if current {
					holds = refresh
				}
			}
			if holds == "" || e.grants() != 1 {
				t.Fatalf("%d at once: no answer holds, %d grants", n, e.grants())
			}
			e.refreshed(holds)
		}
	}
}
