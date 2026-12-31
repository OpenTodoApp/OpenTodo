package sync

import (
	"context"
	"slices"
	"strings"
	"testing"
)

// people 2.1: person and person_link validation, personal scope and convergence.
func TestPersonValidation(t *testing.T) {
	way := `{"kind":"phone","label":"Work","value":"+49 30 5550 142"}`
	ok := [][2]string{
		{"name", `"Marco Bianchi"`},
		{"name", `"` + strings.Repeat("é", MaxPersonName) + `"`},
		{"name", `"enc:v1:` + strings.Repeat("A", 400) + `"`},
		{"ways", `[]`},
		{"ways", `[` + way + `,{"kind":"email","label":"","value":"marco@example.org"}]`},
		{"ways", `[` + strings.Repeat(way+",", MaxPersonWays-1) + way + `]`},
		{"ways", `"enc:v1:AAAA"`},
		{"remember", `"Allergic to nuts\nDaughter Anna"`},
		{"pinned", `true`},
	}
	for _, tc := range ok {
		if err := Validate(op("x", "person", "p1", tc[0], tc[1], 100, "A")); err != nil {
			t.Errorf("%s=%s refused: %v", tc[0], tc[1], err)
		}
	}
	bad := [][2]string{
		{"name", `""`},
		{"name", `"  "`},
		{"name", `null`},
		{"name", `"a\nb"`},
		{"name", `"` + strings.Repeat("x", MaxPersonName+1) + `"`},
		{"ways", `null`},
		{"ways", `"plain"`},
		{"ways", `[{"kind":"fax","label":"","value":"1"}]`},
		{"ways", `[{"kind":"phone","label":"","value":" "}]`},
		{"ways", `[{"kind":"phone","label":"","value":"1","extra":1}]`},
		{"ways", `[{"kind":"phone","label":"","value":"` + strings.Repeat("1", MaxPersonWayValue+1) + `"}]`},
		{"ways", `[` + strings.Repeat(way+",", MaxPersonWays) + way + `]`},
		{"dates", `null`},
		{"dates", `[{"kind":"name day","label":"","date":"--01-05"}]`},
		{"dates", `[{"kind":"other","label":"","date":"--01-05"}]`},
		{"dates", `[{"kind":"birthday","label":"","date":"2025-02-29"}]`},
		{"dates", `[{"kind":"birthday","label":"","date":"5 January"}]`},
		{"dates", `[{"kind":"birthday","label":"","date":"--01-05","year":1}]`},
		{"dates", `[` + strings.Repeat(`{"kind":"birthday","label":"","date":"--01-05"},`, MaxPersonDates) + `{"kind":"birthday","label":"","date":"--01-05"}]`},
		{"heard_on", `"yesterday"`},
	}
	for _, tc := range bad {
		if err := Validate(op("x", "person", "p1", tc[0], tc[1], 100, "A")); err == nil {
			t.Errorf("%s=%s accepted", tc[0], tc[1])
		}
	}
}

func TestPersonIsPersonalAndConverges(t *testing.T) {
	f := newSharing(t)
	f.add("alice", "bob", "editor")
	f.apply("alice", "A",
		f.op("person", "p-a", "name", `"Marco"`),
		f.op("person_link", "l-a", "person_id", `"p-a"`),
		f.op("person_link", "l-a", "task_id", `"t1"`),
		f.op("person_link", "l-a", "role", `"talk"`),
	)
	ops, _ := f.pullAll("bob", "B", 0)
	for _, o := range ops {
		if o.Entity == "person" || o.Entity == "person_link" {
			t.Fatalf("bob received %+v", o)
		}
	}
	for _, id := range [][3]string{{"person", "p-a", "name"}, {"person_link", "l-a", "role"}} {
		if res := f.apply("bob", "B", f.op(id[0], id[1], id[2], `"about"`)); res.Applied != 0 {
			t.Fatalf("bob wrote alice's %s: %+v", id[0], res)
		}
		if got := f.scopesOf(id[0], id[1]); !slices.Equal(got, []string{"user:alice"}) {
			t.Fatalf("%s lives in %v", id[0], got)
		}
	}

	s := newTestService(t)
	mustApply(t, s, "u1", op("c1", "person_link", "l1", "role", `"talk"`, 100, "phone"))
	mustApply(t, s, "u1", op("c2", "person_link", "l1", "role", `"about"`, 300, "laptop"))
	mustApply(t, s, "u1", op("c3", "person_link", "l1", "role", `"waiting"`, 200, "phone"))
	e, err := s.Get(context.Background(), "u1", "person_link", "l1")
	if err != nil || e == nil || string(e["role"]) != `"about"` {
		t.Fatalf("link = %v, %v", e, err)
	}
}

func TestCircleRuleValidation(t *testing.T) {
	for value, ok := range map[string]bool{
		`""`: true, `"{}"`: true, `"{\"place\":\"Berlin\",\"new\":1}"`: true, `"enc:v1:` + strings.Repeat("A", 2*MaxCircleRule) + `"`: true,
		`null`: false, `{}`: false, `"Berlin"`: false, `"null"`: false, `"[]"`: false, `"{\"place\":\"` + strings.Repeat("x", MaxCircleRule) + `\"}"`: false,
	} {
		if err := Validate(op("x", "circle", "c1", "rule", value, 100, "A")); (err == nil) != ok {
			t.Errorf("rule=%.40s: %v", value, err)
		}
	}
}

// person-pictures 2.1: a photo or cover is "", a JPEG or WebP data URL or ciphertext, within the limit.
func TestPersonPictureValidation(t *testing.T) {
	big := strings.Repeat("A", MaxPersonPicture)
	fits := strings.Repeat("A", (MaxPersonPicture-len("data:image/webp;base64,"))/4*4) // whole base64 quads
	for value, ok := range map[string]bool{
		`""`: true, `"data:image/jpeg;base64,/9j/4AAQ"`: true, `"data:image/webp;base64,UklGRg=="`: true, `"enc:v1:AAAA"`: true,
		`null`: false, `"data:image/svg+xml;base64,PHN2Zz4="`: false, `"data:image/png;base64,iVBORw=="`: false,
		`"https://example.org/face.jpg"`: false, `"data:image/jpeg;base64,not base64!"`: false, `"data:image/jpeg;base64,"`: false,
		`"data:image/webp;base64,` + fits + `"`: true, `"enc:v1:` + fits + `"`: true, `"data:image/jpeg;base64,/9j/\n4AAQ"`: false,
		`"data:image/jpeg;base64,` + big + `"`: false, `"enc:v1:` + big + `"`: false,
	} {
		for _, field := range []string{"photo", "cover"} {
			if err := Validate(op("x", "person", "p1", field, value, 100, "A")); (err == nil) != ok {
				t.Errorf("%s=%.50s: %v", field, value, err)
			}
		}
	}
}
