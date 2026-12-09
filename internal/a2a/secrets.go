package a2a

import (
	"github.com/OpenTodoApp/opentodo/internal/settings"
)

// SecretsName is the secrets file of A2A connections: <data>/secrets/a2a.json,
// one bearer credential per agent account id. Never returned by a route, never
// in an export, never in a log (spec "Credentials stay server-side").
const SecretsName = "a2a"

// Tokens keeps connection credentials in the secrets file.
type Tokens struct{ *settings.SecretsFile }

// NewTokens opens the credentials file of dataDir.
func NewTokens(dataDir string) *Tokens {
	return &Tokens{settings.NewSecretsFile(dataDir, SecretsName)}
}
