package inbox

// Projects kept out of Anytime (OpenSpec change keep-project-out-of-anytime): the
// rule of web/src/lib/anytimeProjects.ts, ported so the assistant tools and `ot`
// list what the app lists. Both read web/src/lib/anytimeProjects.vectors.json.

// Project is the part of a live (not deleted) project the rule reads.
type Project struct {
	ParentID string
	// Out is the project's own out_of_anytime.
	Out bool
}

// OutOfAnytime reports whether Anytime leaves out the project id: its own field
// is on, or that of a live project above it. projects holds the live ones by id;
// a missing parent ends the path, and so does a cycle.
func OutOfAnytime(id string, projects map[string]Project) bool {
	seen := map[string]bool{}
	for id != "" && !seen[id] {
		seen[id] = true
		p, ok := projects[id]
		if !ok {
			return false
		}
		if p.Out {
			return true
		}
		id = p.ParentID
	}
	return false
}
