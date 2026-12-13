// Transcription on a member's own key (OpenSpec change voice-notes-transcribe,
// design D2). When the owner allows member keys, a member who stored an OpenAI
// or Gemini key can have a saved voice note written down by that provider. The
// audio passes through this server in memory for the request only, like the
// owner's speech service: never stored, never logged.
package assistant

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"net/textproto"
	"strings"
	"time"
)

const (
	// OpenAITranscribeModel is the OpenAI speech-to-text model.
	OpenAITranscribeModel = "whisper-1"
	// GeminiTranscribeModel is used when the member did not choose a Gemini model.
	GeminiTranscribeModel = "gemini-2.5-flash"
	transcribeTimeout     = 90 * time.Second
)

// ErrNoOwnTranscriber means the member has no OpenAI or Gemini key in use.
var ErrNoOwnTranscriber = errors.New("own_key_missing")

// ErrTranscribeFailed means the provider failed, refused or timed out.
var ErrTranscribeFailed = errors.New("the provider did not answer")

// OwnTranscriber names the provider that writes down userID's recordings on
// their own key ("openai" or "gemini"), or "" when there is none. The member's
// chosen provider wins; otherwise OpenAI before Gemini.
func (s *Service) OwnTranscriber(ctx context.Context, userID string) (provider, model string) {
	set, err := s.Store.Settings(ctx)
	if err != nil || !set.AllowMemberKeys {
		return "", ""
	}
	sec, err := s.Store.secrets.Load()
	if err != nil {
		return "", ""
	}
	has := func(p string) bool { return sec.Has(UserKey(userID, p)) }
	if c, _ := s.Store.MemberChoice(ctx, userID); c != nil && (c.Provider == OpenAI || c.Provider == Gemini) && has(c.Provider) {
		if c.Provider == Gemini {
			return Gemini, or(c.Model, GeminiTranscribeModel)
		}
		return OpenAI, OpenAITranscribeModel
	}
	switch {
	case has(OpenAI):
		return OpenAI, OpenAITranscribeModel
	case has(Gemini):
		return Gemini, GeminiTranscribeModel
	}
	return "", ""
}

// TranscribeOwn writes down one piece of a recording with userID's own key.
// Gemini takes WAV only; language is an optional ISO 639-1 code.
func (s *Service) TranscribeOwn(ctx context.Context, userID string, audio []byte, contentType, language string) (string, error) {
	provider, model := s.OwnTranscriber(ctx, userID)
	if provider == "" {
		return "", ErrNoOwnTranscriber
	}
	sec, err := s.Store.secrets.Load()
	if err != nil {
		return "", err
	}
	key := sec.Value(UserKey(userID, provider))
	ctx, cancel := context.WithTimeout(ctx, transcribeTimeout)
	defer cancel()
	var req *http.Request
	if provider == OpenAI {
		req, err = openAITranscription(ctx, or(s.OpenAIBaseURL, OpenAIBaseURL), audio, contentType, language)
	} else {
		req, err = geminiTranscription(ctx, or(s.GeminiBaseURL, GeminiBaseURL), model, audio, contentType, language)
	}
	if err != nil {
		return "", err
	}
	req.Header.Set("Authorization", "Bearer "+key)
	resp, err := s.fixed().Do(req)
	if err != nil {
		return "", fmt.Errorf("%w: the request failed", ErrTranscribeFailed)
	}
	defer resp.Body.Close()
	raw, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil || resp.StatusCode != http.StatusOK {
		return "", fmt.Errorf("%w: the provider answered %d", ErrTranscribeFailed, resp.StatusCode)
	}
	if provider == OpenAI {
		var out struct {
			Text string `json:"text"`
		}
		if json.Unmarshal(raw, &out) != nil {
			return "", fmt.Errorf("%w: the answer has no text", ErrTranscribeFailed)
		}
		return strings.TrimSpace(out.Text), nil
	}
	var out struct {
		Choices []struct {
			Message struct {
				Content string `json:"content"`
			} `json:"message"`
		} `json:"choices"`
	}
	if json.Unmarshal(raw, &out) != nil || len(out.Choices) == 0 {
		return "", fmt.Errorf("%w: the answer has no text", ErrTranscribeFailed)
	}
	return strings.TrimSpace(out.Choices[0].Message.Content), nil
}

var audioNames = map[string]string{"audio/webm": "audio.webm", "audio/ogg": "audio.ogg", "audio/mp4": "audio.mp4", "audio/wav": "audio.wav"}

func openAITranscription(ctx context.Context, base string, audio []byte, contentType, language string) (*http.Request, error) {
	var body bytes.Buffer
	mw := multipart.NewWriter(&body)
	h := textproto.MIMEHeader{}
	h.Set("Content-Disposition", fmt.Sprintf(`form-data; name="file"; filename=%q`, or(audioNames[contentType], "audio.wav")))
	h.Set("Content-Type", contentType)
	part, err := mw.CreatePart(h)
	if err != nil {
		return nil, err
	}
	if _, err := part.Write(audio); err != nil {
		return nil, err
	}
	fields := [][2]string{{"model", OpenAITranscribeModel}, {"response_format", "json"}}
	if language != "" {
		fields = append(fields, [2]string{"language", language})
	}
	for _, f := range fields {
		if err := mw.WriteField(f[0], f[1]); err != nil {
			return nil, err
		}
	}
	if err := mw.Close(); err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, base+"/audio/transcriptions", &body)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", mw.FormDataContentType())
	return req, nil
}

// geminiPrompt asks for the words only, in the spoken language.
const geminiPrompt = "Write down exactly what is said in this recording, in the language it is spoken in. Answer with the words only: no title, no notes, no timestamps. Start a new paragraph where the speaker changes topic."

func geminiTranscription(ctx context.Context, base, model string, audio []byte, contentType, language string) (*http.Request, error) {
	if contentType != "audio/wav" {
		return nil, fmt.Errorf("%w: Gemini takes WAV audio", ErrTranscribeFailed)
	}
	prompt := geminiPrompt
	if language != "" {
		prompt += " The language is probably " + language + "."
	}
	payload := map[string]any{
		"model": model,
		"messages": []any{map[string]any{"role": "user", "content": []any{
			map[string]any{"type": "text", "text": prompt},
			map[string]any{"type": "input_audio", "input_audio": map[string]any{"data": base64.StdEncoding.EncodeToString(audio), "format": "wav"}},
		}}},
	}
	body, err := json.Marshal(payload)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, base+"/chat/completions", bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	return req, nil
}
