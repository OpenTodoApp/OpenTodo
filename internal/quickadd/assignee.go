package quickadd

import (
	"regexp"
	"strings"
)

// Member is one person a task in a shared project may be assigned to
// (OpenSpec change quick-add-assignee, D2): the caller lists the members of the
// projects the line may land in, and only those. MemberRef in attributes.ts.
type Member struct {
	ProjectID string `json:"projectId"`
	ID        string `json:"id"`
	Name      string `json:"name"`
	Email     string `json:"email,omitempty"`
}

// memberNameRE is the name part of an `&name` token: letters, digits and
// . _ - ' only, so `&`, `R&D` and `&&` never count.
var memberNameRE = regexp.MustCompile(`^[\p{L}\p{N}._'-]+$`)

// memberQuery is the folded name an `&name` token asks for, or "" when the token
// is not one.
func memberQuery(token string) string {
	if !strings.HasPrefix(token, "&") {
		return ""
	}
	name := trimPunct(token[1:])
	if !memberNameRE.MatchString(name) {
		return ""
	}
	return foldName(name)
}

// memberKeys are the folded names a member answers to: the whole name, its
// first word and the part of the email before the @.
func memberKeys(m Member) []string {
	keys := []string{foldName(m.Name)}
	if first, _, ok := strings.Cut(strings.TrimSpace(m.Name), " "); ok {
		keys = append(keys, foldName(first))
	}
	if local, _, ok := strings.Cut(m.Email, "@"); ok && local != "" {
		keys = append(keys, foldName(local))
	}
	return keys
}

// matchMember resolves the folded query among the members of project (D3):
// one member whose name, first name or email name is the query, else the one
// member whose name or email name starts with it. Nil otherwise, also for a
// line without a target project.
func matchMember(q, project string, members []Member) *Member {
	if q == "" || project == "" {
		return nil
	}
	var exact, prefix []Member
	for _, m := range members {
		if m.ProjectID != project || m.ID == "" {
			continue
		}
		keys := memberKeys(m)
		hit, starts := false, false
		for _, k := range keys {
			if k == "" {
				continue
			}
			hit = hit || k == q
			starts = starts || strings.HasPrefix(k, q)
		}
		if hit {
			exact = append(exact, m)
		}
		if starts {
			prefix = append(prefix, m)
		}
	}
	if len(exact) == 1 {
		return &exact[0]
	}
	if len(exact) == 0 && len(prefix) == 1 {
		return &prefix[0]
	}
	return nil
}
