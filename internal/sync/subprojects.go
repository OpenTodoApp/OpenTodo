package sync

import (
	"context"
	"database/sql"
	"errors"
	"slices"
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
	// SkipLimit marks the sub-projects past the first MaxSubprojects of the
	// walk (in its order: by depth, then id), left as they are.
	SkipLimit = "limit"
)

// MaxSubprojects bounds how many sub-projects one change reaches (design D10):
// one transaction holds them all.
const MaxSubprojects = 200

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
	// Only, when not nil, limits the change to these sub-projects among those
	// still in the tree: an accepted invitation reaches the ones listed when
	// it was made, never one added since (design D4).
	Only []string
}

// SubprojectIDs lists the sub-projects of projectID that actorID can see, in
// walk order, at most MaxSubprojects: what an invitation that includes the
// sub-projects records (design D4).
func (s *Service) SubprojectIDs(ctx context.Context, actorID, projectID string) ([]string, error) {
	subs, err := subprojectsOf(ctx, s.db, actorID, projectID)
	if len(subs) > MaxSubprojects {
		subs = subs[:MaxSubprojects]
	}
	if subs == nil && err == nil {
		subs = []string{}
	}
	return subs, err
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
				if ok, err := ownerSeesParent(ctx, q, actorID, k, id); err != nil {
					return nil, err
				} else if !ok {
					continue // grafted under a project its owner cannot see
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

// ownerSeesParent reports whether the owner of child (the actor for a
// project not shared yet) can see parent (design D9). parent_id is an ordinary
// field: an edge its owner could not have drawn, written before checkParent
// existed or by someone who lost access since, is not followed.
func ownerSeesParent(ctx context.Context, q querier, actorID, child, parent string) (bool, error) {
	owner := actorID
	err := q.QueryRowContext(ctx, `SELECT owner_id FROM project_scopes WHERE project_id = ?`, child).Scan(&owner)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		return false, err
	}
	role, _, err := projectRole(ctx, q, owner, parent)
	return role != "", err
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
	// The tree is read as it is before the change: removing someone from the
	// project must not hide the sub-projects they filed under it.
	var subs []string
	if opts.Subprojects {
		var err error
		if subs, err = subprojectsOf(ctx, tx, actorID, projectID); err != nil {
			return MemberChange{}, err
		}
		if opts.Only != nil {
			subs = slices.DeleteFunc(subs, func(id string) bool { return !slices.Contains(opts.Only, id) })
		}
	}
	ch, err := membershipIn(ctx, tx, actorID, projectID, change(projectID, false))
	if err != nil || !opts.Subprojects {
		return ch, err
	}
	tree := &Subprojects{Changed: []SubprojectChange{}, Skipped: []SubprojectSkip{}}
	if len(subs) > MaxSubprojects {
		for _, sp := range subs[MaxSubprojects:] {
			tree.Skipped = append(tree.Skipped, SubprojectSkip{ProjectID: sp, Reason: SkipLimit})
		}
		subs = subs[:MaxSubprojects]
	}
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

// checkParent refuses a project's parent_id naming a project the author cannot
// see: a shared project they are not a member of, or another account's
// project that is not shared (share-sub-projects, design D9). Otherwise an
// admin could graft a project under one they cannot see, and the owner of
// that one would share it with the tree without knowing. An id stored nowhere
// (a parent created in the same batch, or deleted for good) and the value
// already stored are allowed.
func (r *resolver) checkParent(op Op, scope string) (string, error) {
	parent := StringOf(op.Value)
	if op.Entity != "project" || op.Field != "parent_id" || parent == "" {
		return "", nil
	}
	shared, err := r.projectShared(parent)
	if err != nil {
		return "", err
	}
	if shared {
		if _, member := r.acc.roles[parent]; member {
			return "", nil
		}
	} else {
		holders, err := scopesHolding(r.ctx, r.tx, "project", parent)
		if err != nil {
			return "", err
		}
		if len(holders) == 0 || slices.Contains(holders, r.acc.personal) {
			return "", nil
		}
	}
	stored, err := r.storedField(scope, "project", op.EntityID, "parent_id")
	if err != nil {
		return "", err
	}
	if StringOf(stored) == parent {
		return "", nil
	}
	return ReasonForbidden, nil
}
