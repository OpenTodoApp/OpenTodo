package textutil

import (
	"encoding/json"
	"os"
	"testing"
	"unicode"
)

// The word vectors are shared with web/src/lib/nlp/vocab.test.ts, so the server's
// quick add and Todoist import fold like the device. Note search's Fold is pinned
// by internal/notesearch/testdata/vectors.json.
func TestFoldWordVectors(t *testing.T) {
	raw, err := os.ReadFile("testdata/fold.vectors.json")
	if err != nil {
		t.Fatal(err)
	}
	var v struct{ Word []struct{ In, Out string } }
	if err := json.Unmarshal(raw, &v); err != nil {
		t.Fatal(err)
	}
	if len(v.Word) == 0 {
		t.Fatal("no word vectors")
	}
	for _, c := range v.Word {
		if got := FoldWord(c.In); got != c.Out {
			t.Errorf("FoldWord(%q) = %q, want %q", c.In, got, c.Out)
		}
	}
}

func TestFold(t *testing.T) {
	for in, want := range map[string]string{
		"Café Müller": "cafe muller", "ﬁnance": "finance", "ＡＢＣ": "abc", "Łódź": "łodz",
		"Straße": "straße", "PLAIN ascii": "plain ascii", "": "",
	} {
		if got := Fold(in); got != want {
			t.Errorf("Fold(%q) = %q, want %q", in, got, want)
		}
	}
}

// AppendFoldRune is Fold of one character, for every code point.
func TestAppendFoldRuneMatchesFold(t *testing.T) {
	var dst []rune
	var scratch []byte
	for r := rune(0); r <= unicode.MaxRune; r++ {
		if r >= 0xD800 && r <= 0xDFFF {
			continue
		}
		dst, scratch = AppendFoldRune(dst[:0], scratch, r)
		if got, want := string(dst), Fold(string(r)); got != want {
			t.Fatalf("%U: AppendFoldRune %q, Fold %q", r, got, want)
		}
	}
}
