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
	for _, m := range regexp.MustCompile(`import \{ ([a-z]{2,3}) \} from '\./[a-z]{2,3}'`).FindAllStringSubmatch(string(src), -1) {
		web = append(web, m[1])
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
