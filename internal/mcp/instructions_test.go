package mcp

import (
	"strings"
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/agenttools"
)

// Some clients keep only the first 2,048 characters of a server's instructions:
// the longest text a person can save must not be cut (mcp-custom-instructions D3).
func TestInstructionsStayUnderWhatClientsKeep(t *testing.T) {
	c := agenttools.Caller{Scope: agenttools.ScopeAgent, OwnerAllowsWrites: true, UserAllowsWrites: true, Instructions: strings.Repeat("x", agenttools.MaxInstructions)}
	got := instructions(c)
	if !strings.HasPrefix(got, WriteInstructions) || !strings.HasSuffix(got, c.Instructions) || len(got) >= 2048 {
		t.Fatalf("%d characters: %.80q", len(got), got)
	}
}
