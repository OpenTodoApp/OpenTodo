package sync

import (
	"strings"
	"testing"
)

// Spec "Offline": an agent's results converge to a device that was offline when they
// were written, as any other device's comment does. The agent writes under its
// connection's device; the phone pulls from the cursor it had before going offline.
func TestAgentCommentConvergesToAnOfflineDevice(t *testing.T) {
	f := newSharing(t)
	if _, err := f.s.db.Exec(`INSERT INTO users(id,email,name,password_hash,created_at) VALUES('agent','agent@example.com','agent','h',1)`); err != nil {
		t.Fatal(err)
	}
	f.add("alice", "agent", RoleEditor)
	_, phone := f.pullAll("alice", "phone", 0)

	// The phone is offline; the agent answers the task.
	f.apply("agent", A2ADevice("conn1"),
		f.op("comment", "c1", "task_id", `"t1"`),
		f.op("comment", "c1", "body", `"Which dentist: Rossi or Bianchi?"`),
		f.op("comment", "c1", "author_id", `"agent"`),
		f.op("comment", "c1", "mentions", `[]`),
		f.op("comment", "c1", "created_at", `1700000000000`),
		f.op("comment", "c1", "deleted_at", `null`),
		f.op("comment", "c1", "parent_id", `null`),
		f.op("comment", "c1", "edited_at", `null`),
	)

	// The phone comes back and pulls what it missed.
	ops, _ := f.pullAll("alice", "phone", phone)
	var body string
	for _, op := range ops {
		if op.Entity == "comment" && op.EntityID == "c1" && op.Field == "body" {
			body = string(op.Value)
			if op.Device != A2ADevice("conn1") {
				t.Fatalf("comment device = %q, want %q", op.Device, A2ADevice("conn1"))
			}
		}
	}
	if !strings.Contains(body, "Which dentist") {
		t.Fatalf("offline phone did not receive the agent's comment; pulled %d ops", len(ops))
	}
}
