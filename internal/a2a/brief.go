package a2a

import (
	"errors"
	"strings"
)

// MaxDescription is how many characters of a task's description leave the server
// (OpenSpec change `a2a-dispatch`, spec "Delegation content"). A longer one is cut
// and marked.
const MaxDescription = 20000

// truncatedMarker follows a cut description so the agent knows it is incomplete.
const truncatedMarker = "\n\n[description truncated]"

// ErrEncryptedProject: the task's project is end-to-end encrypted. The server
// cannot read its text, so nothing is sent (design, Risks).
var ErrEncryptedProject = errors.New("not sent: encrypted project")

// Brief is everything a delegation may carry. It is deliberately small: no task
// id, no comments, no labels, no attachments, no other people's names.
type Brief struct {
	Title       string
	Description string
	// Project is the project's name; "" for a task in the Inbox.
	Project string
	// Due is the due date as YYYY-MM-DD; "" when the task has none.
	Due string
	// Encrypted is true for a task in an end-to-end encrypted project.
	Encrypted bool
}

// BuildMessage makes the message that delegates b. messageID is the delegation id
// (the protocol's idempotency handle); it is sent unchanged on every attempt.
func BuildMessage(messageID string, b Brief) (Message, error) {
	if b.Encrypted {
		return Message{}, ErrEncryptedProject
	}
	var sb strings.Builder
	sb.WriteString("Task: ")
	sb.WriteString(strings.TrimSpace(b.Title))
	if p := strings.TrimSpace(b.Project); p != "" {
		sb.WriteString("\nProject: ")
		sb.WriteString(p)
	}
	if d := strings.TrimSpace(b.Due); d != "" {
		sb.WriteString("\nDue: ")
		sb.WriteString(d)
	}
	if desc := strings.TrimSpace(b.Description); desc != "" {
		sb.WriteString("\n\n")
		sb.WriteString(cut(desc, MaxDescription))
	}
	return Message{
		MessageID: messageID,
		Role:      RoleUser,
		Parts:     []Part{{Text: sb.String()}},
	}, nil
}

// cut keeps the first max characters (runes) of s and marks the cut.
func cut(s string, max int) string {
	n := 0
	for i := range s {
		if n == max {
			return s[:i] + truncatedMarker
		}
		n++
	}
	return s
}
