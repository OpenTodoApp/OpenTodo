package a2a

import (
	"database/sql"
	"log/slog"

	"github.com/OpenTodoApp/opentodo/internal/settings"
)

// SettingKey is the owner switch for A2A delegation (OpenSpec change
// `a2a-dispatch`, design D9). It is off by default and has no environment
// variable: while it is off, no task leaves the server.
const SettingKey = "integrations.a2a"

// NewSwitch is the owner switch over db, off unless the owner turned it on.
func NewSwitch(db *sql.DB, log *slog.Logger) *settings.Switch {
	return settings.NewSwitch(db, SettingKey, settings.SwitchOptions{Default: false, Log: log})
}
