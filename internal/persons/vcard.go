package persons

import (
	"iter"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"unicode"
	"unicode/utf8"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Contact is a person read from a vCard (OpenSpec change people-address-book, D4).
type Contact struct {
	Name     string             `json:"name"`
	Nickname string             `json:"nickname"`
	Ways     []opsync.PersonWay `json:"ways"`
	About    string             `json:"about"`
	Remember string             `json:"remember"`
	// Dates holds their birthday (people-in-touch D1).
	Dates []opsync.PersonDate `json:"dates"`
}

const (
	maxContactText = 10_000
	// maxVcardLine bounds a property: a longer one is none of what is kept.
	maxVcardLine = 131_072
)

type vcardProp struct {
	group, name string
	types       []string
	value       string
	omitYear    string
}

var (
	// vcardFile matches the properties whose value is a file: they are skipped.
	vcardFile      = regexp.MustCompile(`(?i)^(?:[\w-]+\.)?(?:PHOTO|LOGO|SOUND|KEY)[;:]`)
	vcardPrintable = regexp.MustCompile(`(?i)^[^:]*;(?:ENCODING=)?QUOTED-PRINTABLE[;:]`)
	vcardScheme    = regexp.MustCompile(`(?i)^(?:tel|mailto):`)
	vcardLabel     = regexp.MustCompile(`^_\$!<(.*)>!\$_$`)
	vcardBreak     = strings.NewReplacer("\r\n", "\n", "\r", "\n")
	vcardKinds     = map[string]string{"TEL": "phone", "EMAIL": "email", "URL": "link", "ADR": "address"}
)

// vcardLines joins folded lines: those that begin with a space, and
// quoted-printable ones that end with "=".
func vcardLines(text string) iter.Seq[string] {
	return func(yield func(string) bool) {
		var b strings.Builder
		var skip, printable, soft bool
		for raw := range strings.SplitSeq(vcardBreak.Replace(text), "\n") {
			folded := !soft && (strings.HasPrefix(raw, " ") || strings.HasPrefix(raw, "\t"))
			if !soft && !folded {
				if b.Len() > 0 && !yield(b.String()) {
					return
				}
				b.Reset()
				skip, printable = vcardFile.MatchString(raw), vcardPrintable.MatchString(raw)
			}
			if folded {
				raw = raw[1:]
			}
			soft = !skip && printable && strings.HasSuffix(raw, "=")
			if skip || b.Len() >= maxVcardLine {
				continue
			}
			if soft {
				raw = raw[:len(raw)-1]
			}
			b.WriteString(raw[:min(len(raw), maxVcardLine-b.Len())])
		}
		if b.Len() > 0 {
			yield(b.String())
		}
	}
}

func fromPrintable(v string) string {
	var b strings.Builder
	for i := 0; i < len(v); i++ {
		if v[i] == '=' && i+2 < len(v) {
			if n, err := strconv.ParseUint(v[i+1:i+3], 16, 8); err == nil {
				b.WriteByte(byte(n))
				i += 2
				continue
			}
		}
		b.WriteByte(v[i])
	}
	return strings.ToValidUTF8(b.String(), "\uFFFD")
}

func parseVcardLine(line string) (vcardProp, bool) {
	// The colon that ends the name is the first one outside quotes.
	quoted, end := false, -1
	for i := 0; i < len(line) && end < 0; i++ {
		switch {
		case line[i] == '"':
			quoted = !quoted
		case line[i] == ':' && !quoted:
			end = i
		}
	}
	if end < 1 {
		return vcardProp{}, false
	}
	params := strings.Split(line[:end], ";")
	p := vcardProp{name: params[0], value: line[end+1:]}
	if group, name, ok := strings.Cut(params[0], "."); ok {
		p.group, p.name = strings.ToUpper(group), name
	}
	p.name = strings.ToUpper(p.name)
	for _, param := range params[1:] {
		// Version 2.1 writes TEL;HOME: for TEL;TYPE=HOME:
		key, value, ok := strings.Cut(param, "=")
		if !ok {
			key, value = "TYPE", param
		}
		switch {
		case strings.EqualFold(value, "QUOTED-PRINTABLE"):
			p.value = fromPrintable(line[end+1:])
		case strings.EqualFold(key, "X-APPLE-OMIT-YEAR"):
			p.omitYear = value
		case strings.EqualFold(key, "TYPE"):
			p.types = append(p.types, strings.Split(strings.ToLower(strings.ReplaceAll(value, `"`, "")), ",")...)
		}
	}
	return p, true
}

func unescapeVcard(s string) string {
	var b strings.Builder
	esc := false
	for _, r := range s {
		switch {
		case esc && (r == 'n' || r == 'N'):
			b.WriteByte('\n')
		case !esc && r == '\\':
			esc = true
			continue
		default:
			b.WriteRune(r)
		}
		esc = false
	}
	if esc {
		b.WriteByte('\\')
	}
	return strings.TrimSpace(b.String())
}

// splitVcard cuts at a separator that is not escaped.
func splitVcard(s string, sep byte) []string {
	var out []string
	start := 0
	for i := 0; i < len(s); i++ {
		switch s[i] {
		case '\\':
			i++
		case sep:
			out = append(out, unescapeVcard(s[start:i]))
			start = i + 1
		}
	}
	return append(out, unescapeVcard(s[min(start, len(s)):]))
}

func cutRunes(s string, max int) string {
	if utf8.RuneCountInString(s) > max {
		s = string([]rune(s)[:max])
	}
	return strings.TrimSpace(s)
}

func oneLine(s string) string { return strings.Join(strings.Fields(s), " ") }

func filled(list []string) []string {
	return slices.DeleteFunc(list, func(s string) bool { return s == "" })
}

var vcardDay = regexp.MustCompile(`^(\d{4}|--)-?(\d\d)-?(\d\d)(?:T.*)?$`)

// birthday reads BDAY: 19860105, 1986-01-05, --0105 or --01-05. Apple writes a
// day without a year in the year its X-APPLE-OMIT-YEAR names.
func birthday(card []vcardProp) []opsync.PersonDate {
	for _, p := range card {
		m := vcardDay.FindStringSubmatch(strings.TrimSpace(p.value))
		if p.name != "BDAY" || m == nil {
			continue
		}
		if m[1] == "--" || m[1] == p.omitYear {
			m[1] = "-"
		}
		d := opsync.PersonDate{Kind: "birthday", Date: m[1] + "-" + m[2] + "-" + m[3]}
		if _, _, _, ok := d.Day(); ok {
			return []opsync.PersonDate{d}
		}
	}
	return []opsync.PersonDate{}
}

// waysOf reads how to reach them; labels are those of one's own, by group.
func waysOf(card []vcardProp, labels map[string]string) []opsync.PersonWay {
	ways := []opsync.PersonWay{}
	for _, p := range card {
		kind := vcardKinds[p.name]
		if kind == "" {
			continue
		}
		value := vcardScheme.ReplaceAllString(unescapeVcard(p.value), "")
		if kind == "address" {
			// Post box, extended, street, town, region, code, country: street first, then code and town.
			a := append(splitVcard(p.value, ';'), make([]string, 7)...)
			parts := filled([]string{a[1], a[2], a[0], oneLine(a[5] + " " + a[3]), a[4], a[6]})
			for i := range parts {
				parts[i] = oneLine(parts[i])
			}
			value = strings.Join(parts, ", ")
		}
		if value == "" {
			continue
		}
		label, own := labels[p.group]
		if !own {
			if i := slices.IndexFunc(p.types, func(x string) bool { return x == "cell" || x == "mobile" || x == "work" || x == "home" }); i >= 0 {
				label = p.types[i]
			}
			if label == "cell" {
				label = "mobile"
			}
		}
		ways = append(ways, opsync.PersonWay{Kind: kind, Label: label, Value: value})
	}
	return ways
}

// labelOf reads X-ABLabel; Apple writes its own ones as _$!<Home>!$_.
func labelOf(value string) string { return vcardLabel.ReplaceAllString(unescapeVcard(value), "$1") }

func contactOf(card []vcardProp) (Contact, bool) {
	first := func(name string) string {
		for _, p := range card {
			if p.name == name && strings.TrimSpace(p.value) != "" {
				return p.value
			}
		}
		return ""
	}
	// Apple writes a label of one's own as item1.X-ABLabel beside item1.TEL.
	labels := map[string]string{}
	for _, p := range card {
		if p.group != "" && p.name == "X-ABLABEL" {
			labels[p.group] = labelOf(p.value)
		}
	}
	ways := waysOf(card, labels)
	org := strings.Join(filled(splitVcard(first("ORG"), ';')), ", ")
	names := []string{unescapeVcard(first("FN")), nameOf(first("N")), org}
	if len(ways) > 0 {
		names = append(names, ways[0].Value)
	}
	name := ""
	for _, s := range names {
		if name = oneLine(s); name != "" {
			break
		}
	}
	if name == "" {
		return Contact{}, false
	}
	about := []string{unescapeVcard(first("TITLE")), org}
	if org == name {
		about[1] = ""
	}
	return Contact{
		Name: cutRunes(name, opsync.MaxPersonName), Nickname: cutRunes(strings.Join(filled(splitVcard(first("NICKNAME"), ',')), ", "), opsync.MaxPersonName),
		Ways: ways, About: cutRunes(strings.Join(filled(about), ", "), maxContactText), Remember: cutRunes(unescapeVcard(first("NOTE")), maxContactText),
		Dates: birthday(card),
	}, true
}

// ReadVcards reads the people of vCards 2.1 to 4.0 in their order, at most
// limit; the groups an address book keeps are not people. It is the twin of
// web/src/lib/vcard.ts: both read vcard.vectors.json.
func ReadVcards(text string, limit int) []Contact {
	var out []Contact
	var card []vcardProp
	open := false
	for line := range vcardLines(strings.TrimPrefix(text, "\uFEFF")) {
		p, ok := parseVcardLine(line)
		if !ok {
			continue
		}
		edge := strings.EqualFold(strings.TrimSpace(p.value), "VCARD")
		switch {
		case p.name == "BEGIN" && edge:
			card, open = nil, true
		case p.name == "END" && edge && open:
			open = false
			if slices.ContainsFunc(card, func(x vcardProp) bool {
				return (x.name == "KIND" || x.name == "X-ADDRESSBOOKSERVER-KIND") && strings.EqualFold(strings.TrimSpace(x.value), "group")
			}) {
				continue
			}
			if c, ok := contactOf(card); ok {
				if out = append(out, c); len(out) == limit {
					return out
				}
			}
		case open:
			card = append(card, p)
		}
	}
	return out
}

// Storable is the contact as a person may hold it: no control characters, no
// way twice, within the limits of internal/sync.
func (c Contact) Storable() Contact {
	line := func(s string, max int) string {
		return cutRunes(oneLine(strings.Map(dropControl, s)), max)
	}
	text := func(s string) string {
		return strings.TrimSpace(strings.Map(func(r rune) rune {
			if r == '\n' || r == '\t' {
				return r
			}
			return dropControl(r)
		}, s))
	}
	out := Contact{Name: line(c.Name, opsync.MaxPersonName), Nickname: line(c.Nickname, opsync.MaxPersonName),
		Ways: []opsync.PersonWay{}, About: text(c.About), Remember: text(c.Remember), Dates: c.Dates}
	seen := map[string]bool{}
	for _, w := range c.Ways {
		w.Label, w.Value = line(w.Label, opsync.MaxPersonWayLabel), line(w.Value, opsync.MaxPersonWayValue)
		k := w.Kind + ":" + key(w.Value)
		if w.Value == "" || seen[k] || len(out.Ways) == opsync.MaxPersonWays {
			continue
		}
		seen[k] = true
		out.Ways = append(out.Ways, w)
	}
	return out
}

// Size is the bytes of the contact's text.
func (c Contact) Size() int {
	n := len(c.Name) + len(c.Nickname) + len(c.About) + len(c.Remember)
	for _, w := range c.Ways {
		n += len(w.Label) + len(w.Value)
	}
	return n
}

func dropControl(r rune) rune {
	if r == '\n' || r == '\t' {
		return ' '
	}
	if unicode.IsControl(r) {
		return -1
	}
	return r
}

// AlreadySaved tells whether somebody is among the saved people: the same name
// with an email address or phone number they have (alreadySaved in persons.ts).
func AlreadySaved(saved []Contact) func(Contact) bool {
	keys := func(c Contact) []string {
		var out []string
		for _, w := range c.Ways {
			v := ""
			switch w.Kind {
			case "email":
				v = key(w.Value)
			case "phone":
				v = strings.Map(func(r rune) rune {
					if r < '0' || r > '9' {
						return -1
					}
					return r
				}, w.Value)
			}
			if v != "" {
				out = append(out, key(c.Name)+"\n"+v)
			}
		}
		return out
	}
	have := map[string]bool{}
	for _, c := range saved {
		for _, k := range keys(c) {
			have[k] = true
		}
	}
	return func(c Contact) bool { return slices.ContainsFunc(keys(c), func(k string) bool { return have[k] }) }
}
