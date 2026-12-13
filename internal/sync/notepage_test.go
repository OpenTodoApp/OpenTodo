package sync

import (
	"encoding/json"
	"slices"
	"strconv"
	"testing"
)

func TestSortCommentsTieBreak(t *testing.T) {
	c := func(id, parent string, at int64) Entity {
		p := json.RawMessage(`null`)
		if parent != "" {
			p = json.RawMessage(strconv.Quote(parent))
		}
		return Entity{"id": json.RawMessage(strconv.Quote(id)), "parent_id": p, "created_at": json.RawMessage(strconv.FormatInt(at, 10))}
	}
	// A reply written in the same millisecond as threads, read before them and
	// with an id that sorts first: threads come first, then ids decide.
	list := []Entity{c("b", "", 5), c("a", "z", 5), c("z", "", 5), c("y", "", 1)}
	sortComments(list)
	var got []string
	for _, e := range list {
		got = append(got, StringOf(e["id"]))
	}
	if want := []string{"y", "b", "z", "a"}; !slices.Equal(got, want) {
		t.Fatalf("order = %v, want %v", got, want)
	}
}
