package sync

import (
	"encoding/json"

	"github.com/OpenTodoApp/opentodo/internal/supporter"
)

// SetSupporterKeys replaces the project's public keys (tests).
func (s *Service) SetSupporterKeys(v supporter.Verifier) { s.supporterKeys = v }

// SupporterKeysTrusted reports whether this version can check a badge at all.
func (s *Service) SupporterKeysTrusted() bool { return len(s.supporterKeys) > 0 }

// CheckSupporterKey returns what a badge's key says when it is genuine and was
// made for the account of userID.
func (s *Service) CheckSupporterKey(key, userID string) (supporter.Badge, error) {
	return s.supporterKeys.Check(key, userID)
}

// forgedSupporter reports whether op sets a badge that its author does not
// have. It runs where every write passes and the author is known, so sync, the
// REST API, an import and any other writer meet the same check. Taking the
// badge off is always allowed.
func (b *applyBatch) forgedSupporter(op Op) bool {
	if op.Entity != "user_prefs" || op.Field != "supporter" {
		return false
	}
	var key string
	if json.Unmarshal(op.Value, &key) != nil {
		return true
	}
	if key == "" {
		return false
	}
	_, err := b.s.CheckSupporterKey(key, b.userID)
	return err != nil
}
