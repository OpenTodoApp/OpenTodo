package sync

import "encoding/json"

// The one set of readers for op values and entity fields. Each reads leniently:
// a value that is absent, null, of another type or not JSON reads as the zero
// value, so callers never branch on decode errors.

// IsNull reports whether an op or field value is absent or JSON null.
func IsNull(raw json.RawMessage) bool { return len(raw) == 0 || string(raw) == "null" }

// StringOf is a string op value, "" when absent, null or not a string.
func StringOf(raw json.RawMessage) string {
	var s string
	_ = json.Unmarshal(raw, &s)
	return s
}

// NumberOf is a number op value, 0 when absent, null or not a number.
func NumberOf(raw json.RawMessage) float64 {
	var f float64
	_ = json.Unmarshal(raw, &f)
	return f
}

// BoolOf is a boolean op value, false when absent, null or not a boolean.
func BoolOf(raw json.RawMessage) bool {
	var b bool
	_ = json.Unmarshal(raw, &b)
	return b
}

// JSONOf is v as an op value; v must be JSON-encodable.
func JSONOf(v any) json.RawMessage {
	b, _ := json.Marshal(v)
	return b
}

// String is field f as a string (StringOf).
func (e Entity) String(f string) string { return StringOf(e[f]) }

// Number is field f as a number (NumberOf).
func (e Entity) Number(f string) float64 { return NumberOf(e[f]) }

// Bool is field f as a boolean (BoolOf).
func (e Entity) Bool(f string) bool { return BoolOf(e[f]) }
