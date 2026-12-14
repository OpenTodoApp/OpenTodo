package assistant

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

// transcribeFixture is a service whose OpenAI and Gemini hosts are one fake;
// the owner enabled OpenAI and allows member keys.
func transcribeFixture(t *testing.T, allow bool) (*Service, *[]*http.Request, *[]string) {
	t.Helper()
	var reqs []*http.Request
	var bodies []string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		b, _ := io.ReadAll(r.Body)
		reqs, bodies = append(reqs, r), append(bodies, string(b))
		if strings.HasSuffix(r.URL.Path, "/audio/transcriptions") {
			_, _ = io.WriteString(w, `{"text":" from openai "}`)
			return
		}
		_, _ = io.WriteString(w, `{"choices":[{"message":{"content":"from gemini\n"}}]}`)
	}))
	t.Cleanup(srv.Close)
	svc := NewService(newTestStore(t), nil)
	svc.OpenAIBaseURL, svc.GeminiBaseURL, svc.Fixed = srv.URL+"/openai", srv.URL+"/gemini", srv.Client()
	set := Defaults()
	set.Enabled, set.DefaultProvider, set.AllowMemberKeys = true, OpenAI, allow
	set.Providers[OpenAI] = ProviderSettings{Enabled: true, Model: "gpt-x"}
	op := "sk-operator"
	if _, err := svc.Store.SaveSettings(context.Background(), "owner", set, KeyChange{OpenAI: &op}, Network{}.CheckBaseURL, nil); err != nil {
		t.Fatal(err)
	}
	return svc, &reqs, &bodies
}

func TestTranscribeOwnNeedsMemberKeys(t *testing.T) {
	ctx := context.Background()
	svc, reqs, _ := transcribeFixture(t, false)
	if err := svc.Store.SetUserKey(ctx, "u1", OpenAI, "sk-own", nil); err != nil {
		t.Fatal(err)
	}
	// The owner's switch is off: the member's key is not used, and the
	// operator's key never writes down a member's recording.
	if p, _ := svc.OwnTranscriber(ctx, "u1"); p != "" {
		t.Fatalf("provider %q", p)
	}
	if _, err := svc.TranscribeOwn(ctx, "u1", []byte("RIFF"), "audio/wav", ""); !errors.Is(err, ErrNoOwnTranscriber) {
		t.Fatalf("err %v", err)
	}
	if p, _ := svc.OwnTranscriber(ctx, "u2"); p != "" || len(*reqs) != 0 {
		t.Fatalf("provider %q, %d requests", p, len(*reqs))
	}
}

func TestTranscribeOwnOpenAI(t *testing.T) {
	ctx := context.Background()
	svc, reqs, bodies := transcribeFixture(t, true)
	if err := svc.Store.SetUserKey(ctx, "u1", OpenAI, "sk-own", nil); err != nil {
		t.Fatal(err)
	}
	text, err := svc.TranscribeOwn(ctx, "u1", []byte("RIFF-audio"), "audio/wav", "it")
	if err != nil || text != "from openai" {
		t.Fatalf("%q %v", text, err)
	}
	r := (*reqs)[0]
	if r.URL.Path != "/openai/audio/transcriptions" || r.Header.Get("Authorization") != "Bearer sk-own" {
		t.Fatalf("%s %s", r.URL.Path, r.Header.Get("Authorization"))
	}
	for _, want := range []string{"whisper-1", "RIFF-audio", `name="language"`} {
		if !strings.Contains((*bodies)[0], want) {
			t.Fatalf("body lacks %q", want)
		}
	}
}

func TestTranscribeOwnGeminiUsesChosenModel(t *testing.T) {
	ctx := context.Background()
	svc, reqs, bodies := transcribeFixture(t, true)
	if err := svc.Store.SetUserKey(ctx, "u1", Gemini, "g-own", nil); err != nil {
		t.Fatal(err)
	}
	if err := svc.Store.SetMemberChoice(ctx, "u1", Gemini, "gemini-pick", nil); err != nil {
		t.Fatal(err)
	}
	if p, m := svc.OwnTranscriber(ctx, "u1"); p != Gemini || m != "gemini-pick" {
		t.Fatalf("%s %s", p, m)
	}
	// Gemini takes WAV only.
	if _, err := svc.TranscribeOwn(ctx, "u1", []byte("x"), "audio/webm", ""); !errors.Is(err, ErrTranscribeFailed) || len(*reqs) != 0 {
		t.Fatalf("err %v", err)
	}
	text, err := svc.TranscribeOwn(ctx, "u1", []byte("wav"), "audio/wav", "")
	if err != nil || text != "from gemini" {
		t.Fatalf("%q %v", text, err)
	}
	var sent struct {
		Model    string `json:"model"`
		Messages []struct {
			Content []map[string]any `json:"content"`
		} `json:"messages"`
	}
	if err := json.Unmarshal([]byte((*bodies)[0]), &sent); err != nil {
		t.Fatal(err)
	}
	if (*reqs)[0].URL.Path != "/gemini/chat/completions" || sent.Model != "gemini-pick" || sent.Messages[0].Content[1]["type"] != "input_audio" {
		t.Fatalf("%s %+v", (*reqs)[0].URL.Path, sent)
	}
}

func TestTranscribeOwnProviderError(t *testing.T) {
	ctx := context.Background()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusUnauthorized) }))
	defer srv.Close()
	svc, _, _ := transcribeFixture(t, true)
	svc.OpenAIBaseURL, svc.Fixed = srv.URL, srv.Client()
	if err := svc.Store.SetUserKey(ctx, "u1", OpenAI, "bad", nil); err != nil {
		t.Fatal(err)
	}
	_, err := svc.TranscribeOwn(ctx, "u1", []byte("x"), "audio/wav", "")
	if !errors.Is(err, ErrTranscribeFailed) || strings.Contains(err.Error(), "bad") {
		t.Fatalf("err %v", err)
	}
}
