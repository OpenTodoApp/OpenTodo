package calsync

import (
	"context"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/settings"
)

// SecretsName is the secrets file of calendar sync: <data>/secrets/calendar-sync.json
// (design D3). Backups exclude the directory and the export never reads it.
const SecretsName = "calendar-sync"

// GoogleSecretKey holds the owner's Google client secret in the same file.
const GoogleSecretKey = "google.client_secret"

// MicrosoftSecretKey holds the owner's Microsoft client secret (outlook-calendar-sync D2).
const MicrosoftSecretKey = "microsoft.client_secret"

// reserved keys are never swept.
func reserved(key string) bool {
	return strings.HasPrefix(key, "google.") || strings.HasPrefix(key, "microsoft.")
}

// Secrets keeps connection passwords and refresh tokens, and the Google and
// Microsoft client secrets, in the secrets file.
type Secrets struct{ *settings.SecretsFile }

// NewSecrets opens the secrets file of dataDir.
func NewSecrets(dataDir string) *Secrets {
	return &Secrets{settings.NewSecretsFile(dataDir, SecretsName)}
}

// Sweep removes the secrets of connections that no longer exist (an account
// deleted, its rows gone by cascade) and reports how many it removed; the
// Google and Microsoft client secrets stay.
func (s *Secrets) Sweep(ctx context.Context, store *Store) (int, error) {
	live, err := store.IDs(ctx)
	if err != nil {
		return 0, err
	}
	return s.SecretsFile.Sweep(func(k string) bool { return live[k] || reserved(k) })
}
