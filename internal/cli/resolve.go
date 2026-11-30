package cli

import "strings"

// resolveRef finds the row whose id is ref or whose name equals it ignoring
// case, else the one row whose id starts with ref. noun and list word the
// errors ("frame", "ot frames"); name may be nil. With namePrefix a name match
// counts only like an id prefix (slots).
func resolveRef[T any](rows []T, ref, noun, list string, id, name func(*T) string, namePrefix bool) (*T, error) {
	var hit *T
	for i := range rows {
		r := &rows[i]
		named := name != nil && strings.EqualFold(name(r), ref)
		if id(r) == ref || named && !namePrefix {
			return r, nil
		}
		if strings.HasPrefix(id(r), ref) || named {
			if hit != nil {
				return nil, usageErr("%q matches more than one %s; use more of its id", ref, noun)
			}
			hit = r
		}
	}
	if hit == nil {
		return nil, usageErr("no %s %q (see `%s`)", noun, ref, list)
	}
	return hit, nil
}
