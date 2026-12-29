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

// vcardWriter collects the lines of a card; item counts its groups.
type vcardWriter struct {
	lines []string
	item  int
}

// head begins the card with who it is, and with parts their name in its parts.
func (w *vcardWriter) head(p opsync.Entity, uid string, parts bool) {
	name := strings.TrimSpace(p.String("name"))
	w.lines = append(w.lines, "BEGIN:VCARD", "VERSION:3.0", "UID:"+escapeVcard(uid))
	if parts {
		// The last word is taken for the surname, which only sorts the list; FN is the name shown.
		given, family := name, ""
		if i := strings.LastIndexByte(name, ' '); i >= 0 {
			given, family = name[:i], name[i+1:]
		}
		w.lines = append(w.lines, "N:"+escapeVcard(family)+";"+escapeVcard(given)+";;;")
	}
	w.lines = append(w.lines, "FN:"+escapeVcard(name))
	if nick := escapeVcard(p.String("nickname")); nick != "" {
		w.lines = append(w.lines, "NICKNAME:"+nick)
	}
}

func (w *vcardWriter) ways(ways []opsync.PersonWay) {
	for _, way := range ways {
		value := escapeVcard(way.Value)
		if way.Kind == "address" {
			value = ";;" + value + ";;;;"
		}
		label := strings.TrimSpace(way.Label)
		property := vcardProperties[way.Kind]
		if kind := vcardTypes[strings.ToLower(label)]; kind != "" {
			w.lines = append(w.lines, property+";TYPE="+kind+":"+value)
			continue
		}
		if label == "" {
			w.lines = append(w.lines, property+":"+value)
			continue
		}
		w.item++
		w.lines = append(w.lines, fmt.Sprintf("item%d.%s:%s", w.item, property, value), fmt.Sprintf("item%d.X-ABLabel:%s", w.item, escapeVcard(label)))
	}
}

func (w *vcardWriter) birthday(d *opsync.PersonDate) {
	if d == nil {
		return
	}
	if rest, ok := strings.CutPrefix(d.Date, "-"); ok {
		w.lines = append(w.lines, "BDAY;X-APPLE-OMIT-YEAR="+vcardNoYear+":"+vcardNoYear+rest)
	} else {
		w.lines = append(w.lines, "BDAY:"+d.Date)
	}
}

func (w *vcardWriter) String() string {
	var b strings.Builder
	for _, line := range append(w.lines, "END:VCARD") {
		foldVcard(&b, line)
	}
	return b.String()
}

// WriteVcard is a person as a vCard 3.0 (OpenSpec change people-vcard): their
// name, nickname, how to reach them and, while they live, their birthday. What
// the user keeps to themselves about somebody stays out of it. It is the twin
// of web/src/lib/vcardWrite.ts: both write vcardWrite.vectors.json.
func WriteVcard(p opsync.Entity) string {
	w := vcardWriter{}
	w.head(p, p.String("id"), true)
	w.ways(Ways(p))
	w.birthday(Birthday(p))
	return w.String()
}
