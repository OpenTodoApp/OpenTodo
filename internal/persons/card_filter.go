package persons

import (
	"slices"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/caldav"
)

// CardMatches reports whether a card passes the filter of a CardDAV query (RFC
// 6352 10.5): all or any of its properties, each absent, there, or with a text
// in it. A nil filter, and one without properties, passes everybody.
func CardMatches(card string, filter *caldav.Node) bool {
	if filter == nil {
		return true
	}
	values := map[string][]string{}
	for line := range vcardLines(card) {
		if p, ok := parseVcardLine(line); ok {
			values[p.name] = append(values[p.name], unescapeVcard(p.value))
		}
	}
	return each(filter, "prop-filter", func(prop *caldav.Node) bool {
		have := values[strings.ToUpper(prop.Attr("name"))]
		if prop.Child(filter.Space, "is-not-defined") != nil {
			return len(have) == 0
		}
		return len(have) > 0 && each(prop, "text-match", func(m *caldav.Node) bool {
			hit := slices.ContainsFunc(have, func(v string) bool { return textMatches(v, m) })
			return hit != (m.Attr("negate-condition") == "yes")
		})
	})
}

// each tests the children of a node called local: any of them, or with
// test="allof" all of them. None pass.
func each(n *caldav.Node, local string, pass func(*caldav.Node) bool) bool {
	all := n.Attr("test") == "allof"
	found := false
	for _, c := range n.Children {
		if !c.Is(n.Space, local) {
			continue
		}
		found = true
		if pass(c) != all {
			return !all
		}
	}
	return !found || all
}

func textMatches(value string, m *caldav.Node) bool {
	value, want := strings.ToLower(value), strings.ToLower(strings.TrimSpace(m.Text))
	switch m.Attr("match-type") {
	case "equals":
		return value == want
	case "starts-with":
		return strings.HasPrefix(value, want)
	case "ends-with":
		return strings.HasSuffix(value, want)
	}
	return strings.Contains(value, want)
}
