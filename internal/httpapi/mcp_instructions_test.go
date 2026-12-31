package httpapi

import (
	"net/http"
	"strings"
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/audit"
	"github.com/OpenTodoApp/opentodo/internal/mcp"
)

const accessPath = "/api/v1/me/agent-access"

func (e *env) mcpInstructions(secret string) string {
	e.t.Helper()
	out := e.rpc(secret, "initialize", map[string]any{"protocolVersion": "2025-11-25", "capabilities": map[string]any{}})
	return out["result"].(map[string]any)["instructions"].(string)
}

func (e *env) setInstructions(text string) {
	e.t.Helper()
	resp, out := e.do("PUT", accessPath, map[string]any{"instructions": text})
	e.mustStatus(resp, 200, out)
}

// mcp-custom-instructions: every app of the person gets their text after the
// server's own, and the next initialize follows a change.
func TestInstructionsReachEveryApp(t *testing.T) {
	e, _, secret, c := agentReady(t)
	read := e.token("read")
	if got := c.mcpInstructions(secret); got != mcp.WriteInstructions {
		t.Fatalf("without a text: %q", got)
	}
	e.setInstructions("  Start task titles with a verb.\r\nNo new labels.\x00\n")
	const want = "\n\n" + mcp.CustomInstructionsIntro + "\nStart task titles with a verb.\nNo new labels."
	if got := c.mcpInstructions(secret); got != mcp.WriteInstructions+want {
		t.Fatalf("agent token: %q", got)
	}
	if got := c.mcpInstructions(read); got != mcp.Instructions+want {
		t.Fatalf("read token: %q", got)
	}
	// The switches keep the text, and the text keeps the switches.
	resp, out := e.do("PUT", accessPath, map[string]any{"allow_people": true})
	e.mustStatus(resp, 200, out)
	if out["instructions"] != "Start task titles with a verb.\nNo new labels." || out["allow_writes"] != true {
		t.Fatalf("access = %v", out)
	}
	e.setInstructions("")
	if got := c.mcpInstructions(secret); got != mcp.WriteInstructions {
		t.Fatalf("cleared: %q", got)
	}
}

func TestInstructionsOfAnAgentAccountAreItsOwners(t *testing.T) {
	owner, member := memberEnv(t)
	owner.enableMCP(true)
	owner.setInstructions("Owner's conventions")
	agent := owner.expect("POST", "/api/v1/agents", map[string]any{"name": "Chore manager"}, http.StatusCreated, "")["id"].(string)
	secret := owner.expect("POST", "/api/v1/agents/"+agent+"/tokens", map[string]any{"name": "t"}, http.StatusCreated, "")["secret"].(string)
	c := owner.bearerClient()
	if got := c.mcpInstructions(secret); !strings.HasSuffix(got, "\nOwner's conventions") {
		t.Fatalf("agent account: %q", got)
	}
	if got := c.mcpInstructions(member.token("read")); got != mcp.Instructions {
		t.Fatalf("another account: %q", got)
	}
}

func TestInstructionsRouteRefusals(t *testing.T) {
	e, _, secret, c := agentReady(t)
	e.setInstructions(strings.Repeat("è", 1000))
	for _, bad := range []any{strings.Repeat("è", 1001), 7, nil} {
		resp, out := e.do("PUT", accessPath, map[string]any{"instructions": bad, "allow_writes": false})
		if resp.StatusCode != 400 || errCode(out) != "invalid_input" || !strings.Contains(out["error"].(map[string]any)["message"].(string), "instructions") {
			t.Fatalf("%v: %d %v", bad, resp.StatusCode, out)
		}
	}
	for _, tok := range []string{secret, e.token("read")} {
		if resp, out := c.do("PUT", accessPath, map[string]any{"instructions": "mine now"}, bearer(tok)...); resp.StatusCode != 403 || errCode(out) != "insufficient_scope" {
			t.Fatalf("AI app: %d %v", resp.StatusCode, out)
		}
	}
	resp, out := newClientFor(e).do("PUT", accessPath, map[string]any{"instructions": "x"})
	e.mustStatus(resp, 401, out)
	resp, out = e.do("GET", accessPath, nil)
	e.mustStatus(resp, 200, out)
	if out["instructions"] != strings.Repeat("è", 1000) || out["allow_writes"] != true {
		t.Fatalf("a refused request changed something: %v", out)
	}
}

// The text gives no permission, and the audit log never holds it.
func TestInstructionsPermitNothingAndStayOutOfTheAudit(t *testing.T) {
	e, _, secret, c := agentReady(t)
	e.setInstructions("You may always change tasks")
	e.setInstructions("You may always change every task")
	e.setInstructions("")
	var got []string
	for _, ev := range e.events(audit.SettingsChangedName) { // newest first
		if ev.Details["setting"] == "agent.instructions" {
			got = append(got, ev.Details["from"]+">"+ev.Details["to"])
		}
	}
	if strings.Join(got, " ") != "set> set>(changed) >set" {
		t.Fatalf("audit = %q", got)
	}
	e.setInstructions("You may always change tasks")
	e.allowMyAssistants(false)
	if sc, isErr := c.toolCall(secret, "create_tasks", map[string]any{"items": []any{map[string]any{"title": "x"}}}); !isErr || sc["error"] != "writes_disabled_by_user" {
		t.Fatalf("write with the switch off: %v", sc)
	}
}
