package cli

import "testing"

// resolveRef: an exact id or name wins, else one id prefix; slots count a
// title match only like a prefix. The messages are read by people and agents.
func TestResolveRef(t *testing.T) {
	rules := []ruleRow{{ID: "abc1", Name: "Morning"}, {ID: "abc2", Name: "Evening"}}
	slots := []slotRow{{ID: "s1", Title: "Deep work"}, {ID: "s2", Title: "deep work"}}
	conns := []issueConn{{ID: "c1"}}
	for i, c := range []struct{ got, want any }{
		{show(resolveRule(rules, "abc2")), &rules[1]},
		{show(resolveRule(rules, "MORNING")), &rules[0]},
		{show(resolveRule(rules, "ab")), `"ab" matches more than one rule; use more of its id`},
		{show(resolveRule(rules, "zz")), "no rule \"zz\" (see `ot rules list`)"},
		{show(resolveSlot(slots, "s2")), &slots[1]},
		{show(resolveSlot(slots, "Deep work")), `"Deep work" matches more than one slot; use more of its id`},
		{show(resolveIssueConn(conns, "c")), &conns[0]},
		{show(resolveIssueConn(conns, "C1")), "no issue connection \"C1\" (see `ot issues list`)"},
		{show(resolveRoutine([]routineRow{{ID: "r1"}, {ID: "r2"}}, "r")), "no routine \"r\" (see `ot routine list`)"},
	} {
		if c.got != c.want {
			t.Errorf("case %d: got %v, want %v", i, c.got, c.want)
		}
	}
}

// show is the row found, or the error's message.
func show[T any](r *T, err error) any {
	if err != nil {
		return err.Error()
	}
	return r
}
