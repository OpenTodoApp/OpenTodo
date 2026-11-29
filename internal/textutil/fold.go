package textutil

import (
	"strings"
	"unicode"

	"golang.org/x/text/unicode/norm"
)

// Fold is text for loose comparison, as the web app's note search computes it
// (web/src/lib/noteSearch.ts normalizeText): compatibility-decomposed (NFKD, so
// "ﬁ" reads "fi" and "Ｂ" reads "b"), lower-cased and without combining marks.
// Letters that do not decompose stay whole: "ł", "ø", "đ", "ı" and "ß".
func Fold(s string) string {
	return fold(norm.NFKD, s, isMark)
}

// FoldWord is a word as the quick-add vocabulary reads it (web/src/lib/nlp/vocab
// normalize): lower-cased, canonically decomposed (NFD) without the combining
// diacritics U+0300–U+036F, "ß" as "ss", typographic apostrophes as "'", and
// trailing commas and semicolons dropped. Polish "środę" reads "srode" and Turkish
// "Şubat" reads "subat"; "ł", "ø", "đ" and "ı" stay, as the vocabularies spell
// them ("poniedziałek", "kasım").
func FoldWord(s string) string {
	return strings.TrimRight(fold(norm.NFD, strings.ToLower(s), isDiacritic), ",;")
}

func isMark(r rune) bool      { return unicode.Is(unicode.M, r) }
func isDiacritic(r rune) bool { return r >= 0x300 && r <= 0x36F }

// foldExtra are the letters FoldWord writes otherwise, which no normalization form
// changes.
var foldExtra = map[rune]string{'ß': "ss", '‘': "'", '’': "'", 'ʼ': "'"}

func fold(form norm.Form, s string, drop func(rune) bool) string {
	ascii := true
	for i := 0; i < len(s); i++ {
		if s[i] >= 0x80 {
			ascii = false
			break
		}
	}
	if ascii {
		return strings.ToLower(s) // decomposition leaves ASCII as it is
	}
	var b strings.Builder
	b.Grow(len(s))
	for _, r := range form.String(s) {
		r = unicode.ToLower(r)
		switch {
		case drop(r):
		case form == norm.NFD && foldExtra[r] != "":
			b.WriteString(foldExtra[r])
		default:
			b.WriteRune(r)
		}
	}
	return b.String()
}
