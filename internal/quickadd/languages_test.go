package quickadd

import (
	"os"
	"regexp"
	"slices"
	"testing"
)

// Parser languages may be bundled before their interface catalog is translated.
// Keep the server registry aligned with the web vocabularies, not SHIPPED.
func TestBundledLanguagesMatchWeb(t *testing.T) {
	src, err := os.ReadFile("../../web/src/lib/nlp/vocab/index.ts")
	if err != nil {
		t.Fatal(err)
	}
	var web []string
	// English is imported at the top; every other vocabulary has a loader in LOADERS.
	for _, m := range regexp.MustCompile(`import \{ (en) \} from '\./en'|\n  ([a-z]{2,3}): \(\) => import\('\./[a-z]{2,3}'\)`).FindAllStringSubmatch(string(src), -1) {
		web = append(web, m[1]+m[2])
	}
	if len(web) == 0 {
		t.Fatal("no web vocabularies found")
	}
	for _, code := range Bundled {
		if !slices.Contains(web, code) {
			t.Errorf("quickadd.Bundled has %s without a web vocabulary", code)
		}
		if Vocabularies[code] == nil {
			t.Errorf("quickadd.Bundled has %s without an entry in vocab.json", code)
		}
	}
	for _, code := range web {
		if !slices.Contains(Bundled, code) {
			t.Errorf("web vocabulary %s is missing from quickadd.Bundled", code)
		}
	}
	for code := range Vocabularies {
		if !slices.Contains(Bundled, code) {
			t.Errorf("vocab.json has %s, which quickadd.Bundled does not list", code)
		}
	}
}
