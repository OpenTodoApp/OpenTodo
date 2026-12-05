package sync

import (
	"encoding/json"
)

// Op is one field assignment.
type Op struct {
	ID       string          `json:"id"`
	Entity   string          `json:"entity"`
	EntityID string          `json:"entityId"`
	Field    string          `json:"field"`
	Value    json.RawMessage `json:"value"`
	TS       int64           `json:"ts"`
	Device   string          `json:"device"`
	Seq      int64           `json:"seq,omitempty"`
	// Actor is the account id of the op's author, stamped by the server from the
	// authenticated submitter on every served op (OpenSpec change
	// `comments-and-activity`, design D3). A value sent by a client is ignored:
	// Apply always records the session's account.
	Actor string `json:"actor,omitempty"`
}

// Limits protect the server from abusive or buggy clients.
const (
	MaxOpsPerRequest = 1000
	MaxValueBytes    = 64 * 1024
	MaxIDLen         = 64
	// MaxBlockedBy caps a task's blockers (OpenSpec change task-dependencies).
	MaxBlockedBy = 50
	// MaxManualOrder caps the task ids of a label's or view's own manual order
	// (OpenSpec change view-manual-order, design D2): about 19 KB of UUIDs.
	MaxManualOrder  = 500
	MaxFutureSkewMs = 5 * 60 * 1000
	// MaxDocBytes caps a kDoc value (OpenSpec change collaborative-rich-text): the
	// length of the envelope string, i.e. 256 KB of base64 text. Every other kind
	// keeps MaxValueBytes.
	MaxDocBytes = 256 * 1024
	// MaxPullBytes is the byte budget of one pull page (OpenSpec change
	// `harden-server-edges`): the summed length of the op values it serves. A page
	// stops before the op that would exceed it, but always carries at least one
	// op so a device makes progress; hasMore tells it to ask again.
	MaxPullBytes = 4 * 1024 * 1024
)

// MaxFocusSession is the largest time_entry.focus_session (focus-session-readable D2).
const MaxFocusSession = 99

// MaxReminderOffset bounds reminder.offset_minutes: one year before or after the due time.
const MaxReminderOffset = 525600

// MaxPositiveInt bounds kPositiveInt fields; for estimate_minutes it is one week.
const MaxPositiveInt = 10080
