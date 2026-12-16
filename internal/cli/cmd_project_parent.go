package cli

import (
	"strings"
)

// Sub-projects from the CLI (OpenSpec change cli-project-parent): `ot project
// add --parent` and `ot project edit --parent` set parent_id as the web app's
// New sub-project and Move to do (web/src/lib/ops.ts createProject,
// moveProject). The server checks the tree again on every write.

// parentProject resolves --parent to an open project other than self ("" on add)
// and none of self's sub-projects.
func parentProject(all []project, ref, self string) (*project, error) {
	p, err := findProject(all, ref)
	if err != nil {
		return nil, err
	}
	if p.Archived {
		return nil, usageErr("project %q is archived; restore it first (ot project archive %q --undo)", p.Name, p.Name)
	}
	if self == "" {
		return p, nil
	}
	if p.ID == self {
		return nil, usageErr("a project cannot be its own parent")
	}
	if projectUnder(all, p.ID, self) {
		return nil, usageErr("%q is a sub-project of the project; a project cannot move under its own sub-project", p.Name)
	}
	return p, nil
}

// projectUnder reports whether id is ancestor's sub-project at any depth; a
// cycle in synced data ends the walk.
func projectUnder(all []project, id, ancestor string) bool {
	parents := make(map[string]string, len(all))
	for _, p := range all {
		if p.DeletedAt == nil && p.ParentID != nil {
			parents[p.ID] = *p.ParentID
		}
	}
	seen := map[string]bool{}
	for cur := parents[id]; cur != "" && !seen[cur]; cur = parents[cur] {
		if cur == ancestor {
			return true
		}
		seen[cur] = true
	}
	return false
}

// lastAmongSiblings is a position after every live project under parent ("" for
// the top level) other than self, and not before now (ms): where the web app
// puts a project it moves.
func lastAmongSiblings(all []project, self, parent string, now float64) float64 {
	pos := now
	for _, p := range all {
		under := ""
		if p.ParentID != nil {
			under = *p.ParentID
		}
		if p.ID != self && p.DeletedAt == nil && under == parent && p.Position >= pos {
			pos = p.Position + 1
		}
	}
	return pos
}

// isNone is --parent none: the top level.
func isNone(ref string) bool { return strings.EqualFold(strings.TrimSpace(ref), "none") }
