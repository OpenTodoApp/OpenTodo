package issues

import (
	"context"

	"github.com/OpenTodoApp/opentodo/internal/settings"
)

// SecretsName is the secrets file of issue connections: <data>/secrets/issues.json,
// one entry per connection id (design D3). Backups exclude the directory and
// the export never reads it.
const SecretsName = "issues"

// Tokens keeps connection tokens in the secrets file, keyed by connection id.
type Tokens struct{ *settings.SecretsFile }

// NewTokens opens the tokens file of dataDir.
func NewTokens(dataDir string) *Tokens {
	return &Tokens{settings.NewSecretsFile(dataDir, SecretsName)}
}

// Sweep removes the tokens of connections that no longer exist (an account
// deleted, its rows gone by cascade) and reports how many it removed.
func (t *Tokens) Sweep(ctx context.Context, store *Store) (int, error) {
	live, err := store.IDs(ctx)
	if err != nil {
		return 0, err
	}
	return t.SecretsFile.Sweep(func(id string) bool { return live[id] })
}
