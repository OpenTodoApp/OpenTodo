package persons

import (
	"fmt"
	"strings"
	"unicode"
	"unicode/utf8"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

var (
	vcardProperties = map[string]string{"phone": "TEL", "email": "EMAIL", "link": "URL", "address": "ADR"}
	vcardTypes      = map[string]string{"home": "HOME", "work": "WORK", "mobile": "CELL"}
	vcardEscapes    = strings.NewReplacer(`\`, `\\`, ";", `\;`, ",", `\,`, "\n", `\n`)
)

// vcardNoYear is the year Apple writes for a birthday without one.
const vcardNoYear = "1604"

func escapeVcard(s string) string {
	s = strings.Map(func(r rune) rune {
		if unicode.IsControl(r) && r != '\n' && r != '\t' {
			return -1
		}
		return r
	}, vcardBreak.Replace(strings.TrimSpace(s)))
	return vcardEscapes.Replace(s)
}

// foldVcard writes a line of at most 75 bytes, the rest on lines that begin
// with a space.
func foldVcard(b *strings.Builder, line string) {
	size := 0
	for _, r := range line {
		n := utf8.RuneLen(r)
		if size+n > 75 {
			b.WriteString("\r\n ")
			size = 1
		}
		b.WriteRune(r)
		size += n
	}
	b.WriteString("\r\n")
}

// WriteVcard is a person as a vCard 3.0 (OpenSpec change people-vcard): their
// name, nickname, how to reach them and, while they live, their birthday. What
// the user keeps to themselves about somebody stays out of it. It is the twin
// of web/src/lib/vcardWrite.ts: both write vcardWrite.vectors.json.
func WriteVcard(p opsync.Entity) string {
	// The last word is taken for the surname, which only sorts the list; FN is the name shown.
	name := strings.TrimSpace(p.String("name"))
	given, family := name, ""
	if i := strings.LastIndexByte(name, ' '); i >= 0 {
		given, family = name[:i], name[i+1:]
	}
	lines := []string{"BEGIN:VCARD", "VERSION:3.0", "UID:" + escapeVcard(p.String("id")), "N:" + escapeVcard(family) + ";" + escapeVcard(given) + ";;;", "FN:" + escapeVcard(name)}
	if nick := escapeVcard(p.String("nickname")); nick != "" {
		lines = append(lines, "NICKNAME:"+nick)
	}
	item := 0
	for _, w := range Ways(p) {
		value := escapeVcard(w.Value)
		if w.Kind == "address" {
			value = ";;" + value + ";;;;"
		}
		label := strings.TrimSpace(w.Label)
		property := vcardProperties[w.Kind]
		if kind := vcardTypes[strings.ToLower(label)]; kind != "" {
			lines = append(lines, property+";TYPE="+kind+":"+value)
			continue
		}
		if label == "" {
			lines = append(lines, property+":"+value)
			continue
		}
		item++
		lines = append(lines, fmt.Sprintf("item%d.%s:%s", item, property, value), fmt.Sprintf("item%d.X-ABLabel:%s", item, escapeVcard(label)))
	}
	for _, d := range Dates(p) {
		if _, _, _, ok := d.Day(); d.Kind != "birthday" || !ok || p.String("died_on") != "" {
			continue
		}
		if rest, ok := strings.CutPrefix(d.Date, "-"); ok {
			lines = append(lines, "BDAY;X-APPLE-OMIT-YEAR="+vcardNoYear+":"+vcardNoYear+rest)
		} else {
			lines = append(lines, "BDAY:"+d.Date)
		}
		break
	}
	var b strings.Builder
	for _, line := range append(lines, "END:VCARD") {
		foldVcard(&b, line)
	}
	return b.String()
}
