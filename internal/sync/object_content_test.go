package sync

import (
	"os"
	"regexp"
	"strings"
	"testing"
)

// A content field whose value is a list or an object is sealed as one JSON
// string, and only when the web client knows it: one missing from OBJECT_CONTENT
// in web/src/lib/e2eeEnvelope.ts reaches the server of an encrypted account in
// plain text. A new kind of content is a string kind below or is listed there.
func TestObjectContentIsSealed(t *testing.T) {
	strs := map[kind]bool{kString: true, kNullableString: true, kNullableText: true, kDoc: true, kObjectiveTitle: true,
		kFormBrand: true, kFormIntro: true, kPersonName: true, kCircleRule: true, kMemoryText: true, kPersonPicture: true}
	src, err := os.ReadFile("../../web/src/lib/e2eeEnvelope.ts")
	if err != nil {
		t.Fatal(err)
	}
	line := regexp.MustCompile(`(?m)^const OBJECT_CONTENT.*$`).FindString(string(src))
	for entity, fields := range Schema {
		listed := regexp.MustCompile(`[{ ]` + entity + `: \[([^\]]*)\]`).FindStringSubmatch(line)
		for name, f := range fields {
			if f.Content && !strs[f.Kind] && (listed == nil || !strings.Contains(listed[1], "'"+name+"'")) {
				t.Errorf("%s.%s (%v) is not in OBJECT_CONTENT: it would not be encrypted", entity, name, f.Kind)
			}
		}
	}
}
