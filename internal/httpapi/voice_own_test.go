package httpapi

import (
	"strings"
	"testing"
)

// voice-notes-transcribe: a saved recording is written down on the member's
// own key (via=own) only when the owner allows member keys; /me names the
// provider.
func TestVoiceTranscribeOwnKey(t *testing.T) {
	me := newOwnProviderEnv(t, nil)
	wav := []byte("RIFF....WAVEfmt ")
	resp, raw := me.member.phrase(wav, "audio/wav", "?via=own&seconds=50")
	if resp.StatusCode != 409 || !strings.Contains(raw, "own_key_missing") {
		t.Fatalf("no key = %d %s", resp.StatusCode, raw)
	}
	if _, out := me.member.do("GET", "/api/v1/me", nil); out["speech"].(map[string]any)["own"] != nil {
		t.Fatalf("speech %v", out["speech"])
	}
	me.chooseOpenAI(t)
	_, out := me.member.do("GET", "/api/v1/me", nil)
	if out["speech"].(map[string]any)["own"] != "openai" {
		t.Fatalf("speech %v", out["speech"])
	}
	// The fake answers a chat stream, not a transcription: the request still
	// went to OpenAI with the member's key, and the failure names no key.
	resp, raw = me.member.phrase(wav, "audio/wav", "?via=own&seconds=50")
	if resp.StatusCode != 502 || strings.Contains(raw, memberOpenAIKey) {
		t.Fatalf("own = %d %s", resp.StatusCode, raw)
	}
	me.openai.mu.Lock()
	keys := me.openai.keys
	me.openai.mu.Unlock()
	if len(keys) != 1 || keys[0] != memberOpenAIKey {
		t.Fatalf("keys %v", keys)
	}
	if strings.Contains(me.logs.String(), memberOpenAIKey) {
		t.Fatal("key in logs")
	}
}
