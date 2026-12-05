package sync

import (
	"context"
	"database/sql"
	"errors"
	"sort"
)

// Sharing a project with its sub-projects (OpenSpec change share-sub-projects,
// option A). Adding or removing a person or a group can also make the same
// change on every sub-project the actor can see, each authorized as if it were
// made on that sub-project alone, in the transaction of the project's own
// change. Each sub-project stays a separately shared project: nothing here is
// inherited, and no op changes who can see what.

// Reasons a sub-project was skipped.
const (
	SkipForbidden         = "forbidden"
	SkipAlreadyMember     = "already_member"
	SkipNotInWorkspace    = "not_in_workspace"
	SkipProjectIDConflict = "project_id_conflict"
	SkipEncrypted         = "encrypted"
	SkipOwner             = "owner_must_transfer"
)

// SubprojectChange is one sub-project a change reached: the target's role
// there before and after ("" for none; a group change leaves both empty).
type SubprojectChange struct {
	ProjectID string `json:"projectId"`
	From      string `json:"-"`
	To        string `json:"-"`
}

// SubprojectSkip is one sub-project a change left alone, with why.
type SubprojectSkip struct {
	ProjectID string `json:"projectId"`
	Reason    string `json:"reason"`
}

// Subprojects is what including sub-projects did. Sub-projects the change
// had nothing to do on (a person who is not on it) are in neither list.
type Subprojects struct {
	Changed []SubprojectChange `json:"changed"`
	Skipped []SubprojectSkip   `json:"skipped"`
}

// TreeOptions says whether a membership change includes the sub-projects.
type TreeOptions struct {
	// Subprojects includes every sub-project the actor can see.
	Subprojects bool
	// KeepUnshared leaves sub-projects that are not shared yet as they are,
	// skipped with SkipEncrypted: an account with end-to-end encryption
	// cannot share a project (e2ee D8).
	KeepUnshared bool
}

// errNothingToDo marks a sub-project the change does not apply to (the
// person has no direct grant there, the group no grant): left out of the
// answer altogether.
var errNothingToDo = errors.New("nothing to do on this sub-project")

// skipReason maps a sub-project's refusal onto the reason the answer gives.
// ok is false for an error that must abort the whole change.
func skipReason(err error) (reason string, ok bool) {
	switch {
	case errors.Is(err, errNothingToDo), errors.Is(err, ErrNotFound):
		return "", true
	case errors.Is(err, ErrForbidden), errors.Is(err, ErrInvalidMember):
		return SkipForbidden, true
	case errors.Is(err, ErrAlreadyMember):
		return SkipAlreadyMember, true
	case errors.Is(err, ErrNotInWorkspace):
		return SkipNotInWorkspace, true
	case errors.Is(err, ErrProjectIDConflict):
		return SkipProjectIDConflict, true
	case errors.Is(err, ErrOwnerMustTransfer):
		return SkipOwner, true
	case errors.Is(err, errKeepUnshared):
		return SkipEncrypted, true
	}
	return "", false
}

var errKeepUnshared = errors.New("sub-project not shared yet")

// subprojectsOf walks parent_id down from projectID over the projects actorID
// can see: the live projects of their personal scope (not shared yet) and the
// shared projects they are a member of. Another account's private project is
// never read. Deleted projects and everything below them are skipped; archived
// ones are kept. The visited set bounds the walk when synced data holds a
// cycle. The result is ordered by depth, then id, and never holds projectID.
func subprojectsOf(ctx context.Context, q querier, actorID, projectID string) ([]string, error) {
	type node struct {
		parent  string
		deleted bool
	}
	nodes := map[string]*node{}
	read := func(query string, args ...any) error {
		rows, err := q.QueryContext(ctx, query, args...)
		if err != nil {
			return err
		}
		defer rows.Close()
		for rows.Next() {
			var id, field, value string
			if err := rows.Scan(&id, &field, &value); err != nil {
				return err
			}
			n := nodes[id]
			if n == nil {
				n = &node{}
				nodes[id] = n
			}
			switch field {
			case "parent_id":
				n.parent = StringOf([]byte(value))
			case "deleted_at":
				n.deleted = value != "null" && value != ""
			}
		}
		return rows.Err()
	}
	// The actor's own projects that are not shared: a record in the personal
	// scope whose id names a shared project is not theirs to share.
	if err := read(`SELECT f.entity_id, f.field, f.value FROM scope_fields f
		WHERE f.scope_id = ? AND f.entity = 'project' AND f.field IN ('parent_id','deleted_at')
		AND NOT EXISTS (SELECT 1 FROM project_scopes ps WHERE ps.project_id = f.entity_id)`, PersonalScope(actorID)); err != nil {
		return nil, err
	}
	// The shared projects the actor is a member of, from their own scope only.
	if err := read(`SELECT f.entity_id, f.field, f.value FROM project_members m
		JOIN scope_fields f ON f.scope_id = 'project:' || m.project_id AND f.entity = 'project' AND f.entity_id = m.project_id
		WHERE m.user_id = ? AND f.field IN ('parent_id','deleted_at')`, actorID); err != nil {
		return nil, err
	}
	children := map[string][]string{}
	for id, n := range nodes {
		if n.parent != "" && !n.deleted {
			children[n.parent] = append(children[n.parent], id)
		}
	}
	visited := map[string]bool{projectID: true}
	var out []string
	level := []string{projectID}
	for len(level) > 0 {
		var next []string
		for _, id := range level {
			kids := children[id]
			sort.Strings(kids)
			for _, k := range kids {
				if visited[k] {
					continue // a cycle in synced data
				}
				visited[k] = true
				out = append(out, k)
				next = append(next, k)
			}
		}
		level = next
	}
	return out, nil
}

// memberFn builds the change to make on one project; sub is true for a
// sub-project, where the change only ever adds or raises, or removes what is
// there to remove.
type memberFn func(projectID string, sub bool) func(tx *sql.Tx, role string, shared bool) (MemberChange, error)

// membershipTree runs change on projectID like membershipTx and, with
// opts.Subprojects, on each sub-project the actor can see, in one
// transaction. A sub-project's refusal rolls back only that sub-project (a
// savepoint) and is reported; any other error aborts everything.
func (s *Service) membershipTree(ctx context.Context, actorID, projectID string, opts TreeOptions, change memberFn) (MemberChange, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return MemberChange{}, err
	}
	defer tx.Rollback()
	ch, err := s.treeIn(ctx, tx, actorID, projectID, opts, change)
	if err != nil {
		return MemberChange{}, err
	}
	if err := tx.Commit(); err != nil {
		return MemberChange{}, err
	}
	if s.observer != nil && len(ch.changes) > 0 {
		s.observer(context.WithoutCancel(ctx), ch.changes)
	}
	s.EmitHandOffs(context.WithoutCancel(ctx), ch.changes)
	return ch, nil
}

// treeIn is membershipTree inside a transaction the caller owns.
func (s *Service) treeIn(ctx context.Context, tx *sql.Tx, actorID, projectID string, opts TreeOptions, change memberFn) (MemberChange, error) {
	ch, err := membershipIn(ctx, tx, actorID, projectID, change(projectID, false))
	if err != nil || !opts.Subprojects {
		return ch, err
	}
	subs, err := subprojectsOf(ctx, tx, actorID, projectID)
	if err != nil {
		return MemberChange{}, err
	}
	tree := &Subprojects{Changed: []SubprojectChange{}, Skipped: []SubprojectSkip{}}
	seen := map[string]bool{}
	for _, u := range ch.Audience {
		seen[u] = true
	}
	for _, sp := range subs {
		if _, err := tx.ExecContext(ctx, `SAVEPOINT subproject`); err != nil {
			return MemberChange{}, err
		}
		fn := change(sp, true)
		sc, err := membershipIn(ctx, tx, actorID, sp, func(tx *sql.Tx, role string, shared bool) (MemberChange, error) {
			if !shared && opts.KeepUnshared {
				return MemberChange{}, errKeepUnshared
			}
			return fn(tx, role, shared)
		})
		if err != nil {
			reason, ok := skipReason(err)
			if !ok {
				return MemberChange{}, err
			}
			if _, err := tx.ExecContext(ctx, `ROLLBACK TO subproject`); err != nil {
				return MemberChange{}, err
			}
			if _, err := tx.ExecContext(ctx, `RELEASE subproject`); err != nil {
				return MemberChange{}, err
			}
			if reason != "" {
				tree.Skipped = append(tree.Skipped, SubprojectSkip{ProjectID: sp, Reason: reason})
			}
			continue
		}
		if _, err := tx.ExecContext(ctx, `RELEASE subproject`); err != nil {
			return MemberChange{}, err
		}
		for _, u := range sc.Audience {
			if !seen[u] {
				seen[u] = true
				ch.Audience = append(ch.Audience, u)
			}
		}
		ch.Unassigned = append(ch.Unassigned, sc.Unassigned...)
		ch.changes = append(ch.changes, sc.changes...)
		tree.Changed = append(tree.Changed, SubprojectChange{ProjectID: sp, From: sc.From, To: sc.To})
	}
	ch.Subprojects = tree
	return ch, nil
}
