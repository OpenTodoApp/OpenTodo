package auth

import (
	"context"

	"github.com/OpenTodoApp/opentodo/internal/store"
)

// insertUser writes a new account's users row and its default workspace
// (OpenSpec change workspaces, design D4) through q, which every account
// creation path passes as its transaction. The UNIQUE error of a taken email
// is returned unchanged for the caller to map to ErrEmailTaken. The workspace
// starts with the core only (store.CoreFeatures, issue #2746) when core is true;
// a demo sandbox passes false and keeps every feature.
func insertUser(ctx context.Context, q store.Execer, u *User, hash string, core bool) error {
	if _, err := q.ExecContext(ctx, "INSERT INTO users(id,email,name,password_hash,role,created_at) VALUES(?,?,?,?,?,?)",
		u.ID, u.Email, u.Name, hash, u.Role, u.CreatedAt); err != nil {
		return err
	}
	if err := store.EnsureDefaultWorkspace(ctx, q, u.ID, u.CreatedAt); err != nil {
		return err
	}
	if !core {
		return nil
	}
	return store.StartWithCore(ctx, q, u.ID)
}
