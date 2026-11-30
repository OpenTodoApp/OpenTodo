package sync

import (
	"encoding/json"
	"testing"
)

// fieldInputs are the raw values the readers can meet: absent (nil and an empty
// slice), JSON null, the wrong type, empty and padded values, numbers that do
// not fit, and text that is not JSON.
var fieldInputs = []string{
	"<nil>", "", "null", " null", "null ", `""`, `"a"`, ` "a" `, `"enc:v1:x"`,
	"0", "3", "3.5", "-2", "1e3", "1e999", `"3"`,
	"true", "false", " true", "true ", `"true"`, "1",
	"[]", "{}", `["a"]`, `{"a":1}`, `"a`, "nul", "tru", "{", `"a" "b"`,
}

func fieldRaw(in string) json.RawMessage {
	if in == "<nil>" {
		return nil
	}
	return json.RawMessage(in)
}

// The shapes of the private readers the shared ones replace, kept verbatim so
// this test proves each replacement reads every input the same way.
var (
	legacyStrings = map[string]func(json.RawMessage) string{
		// issues, defaultreminder, rules/plan, rules/engine, push, httpapi
		// slots and fields, agenttools rawText: decode, ignore the error.
		"decode": func(r json.RawMessage) string { var s string; _ = json.Unmarshal(r, &s); return s },
		// sync idValue, webhook idValue, the old StringOf: null check first.
		"null-first": func(r json.RawMessage) string {
			if len(r) == 0 || string(r) == "null" {
				return ""
			}
			var s string
			_ = json.Unmarshal(r, &s)
			return s
		},
		// assistant rawString: "" on any decode error.
		"empty-on-error": func(r json.RawMessage) string {
			var s string
			if json.Unmarshal(r, &s) != nil {
				return ""
			}
			return s
		},
	}
	legacyNumbers = map[string]func(json.RawMessage) float64{
		// rules num, the old NumberOf; agenttools, digest and sync Entity.number
		// guard on the map lookup, which reads a missing field as nil.
		"decode": func(r json.RawMessage) float64 { var f float64; _ = json.Unmarshal(r, &f); return f },
		// habits num: skip null.
		"null-first": func(r json.RawMessage) float64 {
			var f float64
			if len(r) > 0 && string(r) != "null" {
				_ = json.Unmarshal(r, &f)
			}
			return f
		},
	}
	legacyBools = map[string]func(json.RawMessage) bool{
		// agenttools boolean, digest archived.
		"decode": func(r json.RawMessage) bool { var b bool; _ = json.Unmarshal(r, &b); return b },
		// webhook isTrue.
		"decoded-and-true": func(r json.RawMessage) bool { var b bool; return json.Unmarshal(r, &b) == nil && b },
	}
)

func TestSharedReadersMatchTheCopiesTheyReplace(t *testing.T) {
	for _, in := range fieldInputs {
		r := fieldRaw(in)
		e := Entity{"f": r}
		if r == nil {
			e = Entity{}
		}
		for name, old := range legacyStrings {
			if got, want := StringOf(r), old(r); got != want || e.String("f") != want {
				t.Errorf("string %s %q: StringOf=%q Entity.String=%q, copy=%q", name, in, got, e.String("f"), want)
			}
		}
		for name, old := range legacyNumbers {
			if got, want := NumberOf(r), old(r); got != want || e.Number("f") != want {
				t.Errorf("number %s %q: NumberOf=%v Entity.Number=%v, copy=%v", name, in, got, e.Number("f"), want)
			}
		}
		for name, old := range legacyBools {
			if got, want := BoolOf(r), old(r); got != want || e.Bool("f") != want {
				t.Errorf("bool %s %q: BoolOf=%v Entity.Bool=%v, copy=%v", name, in, got, e.Bool("f"), want)
			}
		}
	}
}

func TestSharedReaders(t *testing.T) {
	for _, c := range []struct {
		in   string
		str  string
		num  float64
		bool bool
		null bool
	}{
		{in: "<nil>", null: true},
		{in: "", null: true},
		{in: "null", null: true},
		{in: " null"}, // padded null is not null; it still reads as zero values
		{in: `""`},
		{in: `"a"`, str: "a"},
		{in: ` "a" `, str: "a"},
		{in: "3", num: 3},
		{in: "3.5", num: 3.5},
		{in: "1e999"},         // out of range reads as 0
		{in: `"3"`, str: "3"}, // a numeric string is a string, not a number
		{in: "true", bool: true},
		{in: " true", bool: true},
		{in: `"true"`, str: "true"},
		{in: "1", num: 1}, // 1 is not true
		{in: `"a`},
		{in: "{"},
	} {
		r := fieldRaw(c.in)
		if got := StringOf(r); got != c.str {
			t.Errorf("StringOf(%q) = %q, want %q", c.in, got, c.str)
		}
		if got := NumberOf(r); got != c.num {
			t.Errorf("NumberOf(%q) = %v, want %v", c.in, got, c.num)
		}
		if got := BoolOf(r); got != c.bool {
			t.Errorf("BoolOf(%q) = %v, want %v", c.in, got, c.bool)
		}
		if got := IsNull(r); got != c.null {
			t.Errorf("IsNull(%q) = %v, want %v", c.in, got, c.null)
		}
	}
}

// TestValidateRefusesAnEmptyValue pins why the kind checks can use IsNull: the
// old isNullValue read an empty value as not null, but Validate refuses an
// empty value before any kind check runs, so the two never disagree there.
func TestValidateRefusesAnEmptyValue(t *testing.T) {
	for _, v := range []json.RawMessage{nil, {}} {
		op := Op{ID: "o", Entity: "task", EntityID: "t", Field: "due", Value: v, TS: 1, Device: "d"}
		if err := Validate(op); err == nil {
			t.Fatalf("Validate accepted value %q", v)
		}
	}
	op := Op{ID: "o", Entity: "task", EntityID: "t", Field: "due", Value: json.RawMessage("null"), TS: 1, Device: "d"}
	if err := Validate(op); err != nil {
		t.Fatalf("Validate refused null due: %v", err)
	}
}
