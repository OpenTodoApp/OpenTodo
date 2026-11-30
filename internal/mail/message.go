package mail

import (
	"bytes"
	"cmp"
	"embed"
	"errors"
	"fmt"
	"mime"
	"mime/quotedprintable"
	"net/url"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/ids"
	"golang.org/x/text/language"
)

// Kind is one of the closed set of messages the server sends (design D3).
type Kind string

const (
	KindVerifySignup  Kind = "verify_signup"
	KindPasswordReset Kind = "password_reset"
	KindInvitation    Kind = "invitation"
	KindProjectInvite Kind = "project_invite"
	// KindWorkspaceInvite is a workspace invite link (OpenSpec change workspaces).
	KindWorkspaceInvite Kind = "workspace_invite"
	KindTest            Kind = "test"
	// KindDigest is the opt-in weekly digest (OpenSpec change stats-and-review).
	KindDigest Kind = "digest"
	// KindEmailChange carries the link that confirms a new sign-in email, to
	// the new address; KindEmailChangeNotice tells the old address about it
	// (OpenSpec change settings-refresh D10).
	KindEmailChange       Kind = "email_change"
	KindEmailChangeNotice Kind = "email_change_notice"
	// KindMemberInvitation tells an account that someone asked to add it to a
	// project or workspace, with a link to answer in the app (OpenSpec change
	// member-add-consent). Like a project invite it never names the project.
	KindMemberInvitation Kind = "member_invitation"
	// KindRoutine is a routine's Email me step (OpenSpec change routines-engine,
	// "Routine email"): the subject and text the user's routine produced, to
	// the account's own verified address only.
	KindRoutine Kind = "routine"
)

// Kinds lists every kind.
var Kinds = []Kind{KindVerifySignup, KindPasswordReset, KindInvitation, KindProjectInvite, KindWorkspaceInvite, KindTest, KindDigest, KindEmailChange, KindEmailChangeNotice, KindMemberInvitation, KindRoutine}

// carriesContent marks kinds that include entity content and must never be
// built for an account with end-to-end encryption (design D8): the weekly
// digest of `stats-and-review` (task and project names) and a routine's email.
var carriesContent = map[Kind]bool{KindDigest: true, KindRoutine: true}

// RoutineVars are a routine email's values (KindRoutine only): the routine's
// name and the step's subject and text, as the user's routine produced them.
// Stop is the member's stop link of an Email project members message
// (routines-shared-email); it selects the routine_members variant.
type RoutineVars struct {
	Name, Subject, Text string
	Stop                string
}

// Languages are the supported message languages, English first.
var Languages = []string{"en", "de", "fr", "es", "it", "pt", "zh", "nl", "tr", "pl"}

// Vars are the only values a template sees: the server origin, the link and its
// expiry, the recipient address, the inviter's display name and a project
// role. No entity content ever enters a message.
type Vars struct {
	Link    string
	Expiry  time.Duration
	Inviter string
	Role    string
	// Existing selects the verify_signup variant for an address that already
	// has an account.
	Existing bool
	// Digest holds the weekly digest's numbers and lists (KindDigest only);
	// Link is then the review address.
	Digest *DigestVars
	// Routine holds a routine email's text (KindRoutine only); Link is then
	// the run's address.
	Routine *RoutineVars
}

// Message is one message to render and send.
type Message struct {
	Kind Kind
	To   string
	Lang string
	Vars Vars
	// UserID is the recipient's account when known (for the encryption check
	// and the audit target).
	UserID string
	// ActorID is the account that caused the message, if any.
	ActorID string
	// Origin is the server's public origin, named in the message.
	Origin string
}

//go:embed templates/*.txt
var templateFS embed.FS

// templateData is what a template is executed with. The templates are plain
// text with `{{.Field}}` placeholders for these fields and nothing else: no
// template engine runs on the server, so no reflection-driven method lookup
// keeps the linker from pruning unused code (text/template alone added 13 MB
// to the binary), and a template can never reach a value it is not given.
type templateData struct {
	Origin, Email, Link, Expiry, Inviter, Role string
	// digest fills the digest-only placeholders (KindDigest templates only).
	digest map[string]string
}

// routineKnown are the variables only routine templates may use.
var routineKnown = map[string]bool{"Routine": true, "Subject": true, "Text": true, "Stop": true}

// placeholder matches `{{.Field}}`, with optional spaces inside the braces.
var placeholder = regexp.MustCompile(`\{\{\s*\.(\w+)\s*\}\}`)

// templates maps "<kind>.<lang>" to its text with the placeholders in
// canonical form. Loading panics on a template that uses anything but the
// known placeholders, the way template.Must would on a parse error.
var templates = func() map[string]string {
	known := map[string]bool{"Origin": true, "Email": true, "Link": true, "Expiry": true, "Inviter": true, "Role": true}
	digestKnown := map[string]bool{}
	for _, f := range digestPlaceholders {
		digestKnown[f] = true
	}
	out := map[string]string{}
	entries, _ := templateFS.ReadDir("templates")
	for _, e := range entries {
		raw, _ := templateFS.ReadFile("templates/" + e.Name())
		name := strings.TrimSuffix(e.Name(), ".txt")
		isDigest := strings.HasPrefix(name, string(KindDigest)+".")
		isRoutine := strings.HasPrefix(name, string(KindRoutine)+".") || strings.HasPrefix(name, "routine_members.")
		text := placeholder.ReplaceAllStringFunc(string(raw), func(m string) string {
			field := placeholder.FindStringSubmatch(m)[1]
			if !known[field] && !(isDigest && digestKnown[field]) && !(isRoutine && routineKnown[field]) {
				panic(fmt.Sprintf("mail: template %s uses unknown variable %s", e.Name(), field))
			}
			return "{{." + field + "}}"
		})
		if strings.Contains(strings.ReplaceAll(placeholder.ReplaceAllString(text, ""), "{{.", ""), "{{") {
			panic(fmt.Sprintf("mail: template %s contains an action that is not a known placeholder", e.Name()))
		}
		out[name] = text
	}
	return out
}()

// execute fills a template's placeholders from data.
func (d templateData) execute(text string) string {
	pairs := []string{
		"{{.Origin}}", d.Origin, "{{.Email}}", d.Email, "{{.Link}}", d.Link,
		"{{.Expiry}}", d.Expiry, "{{.Inviter}}", d.Inviter, "{{.Role}}", d.Role,
	}
	for k, v := range d.digest {
		pairs = append(pairs, "{{."+k+"}}", v)
	}
	return strings.NewReplacer(pairs...).Replace(text)
}

var units = map[string][2][2]string{ // lang → {hours {one, many}, days {one, many}}
	"en": {{"hour", "hours"}, {"day", "days"}},
	"de": {{"Stunde", "Stunden"}, {"Tag", "Tagen"}},
	"fr": {{"heure", "heures"}, {"jour", "jours"}},
	"es": {{"hora", "horas"}, {"día", "días"}},
	"it": {{"ora", "ore"}, {"giorno", "giorni"}},
	"pt": {{"hora", "horas"}, {"dia", "dias"}},
	"zh": {{"小时", "小时"}, {"天", "天"}},
	"nl": {{"uur", "uren"}, {"dag", "dagen"}},
	"tr": {{"saat", "saat"}, {"gün", "gün"}},
	"pl": {{"godz.", "godz."}, {"dzień", "dni"}},
}

// formatExpiry writes a duration in hours up to two days and in whole days beyond.
func formatExpiry(d time.Duration, lang string) string {
	u := units[lang]
	h := max(int((d+30*time.Minute)/time.Hour), 1)
	if h > 48 {
		days := (h + 12) / 24
		if days == 1 {
			return "1 " + u[1][0]
		}
		return strconv.Itoa(days) + " " + u[1][1]
	}
	if h == 1 {
		return "1 " + u[0][0]
	}
	return strconv.Itoa(h) + " " + u[0][1]
}

var roleNames = map[string]map[string]string{
	"en": {"admin": "admin", "editor": "editor", "viewer": "viewer", "member": "member"},
	"de": {"admin": "Admin", "editor": "Bearbeiter", "viewer": "Betrachter", "member": "Mitglied"},
	"fr": {"admin": "administrateur", "editor": "éditeur", "viewer": "lecteur", "member": "membre"},
	"es": {"admin": "administrador", "editor": "editor", "viewer": "lector", "member": "miembro"},
	"it": {"admin": "amministratore", "editor": "editor", "viewer": "lettore", "member": "membro"},
	"pt": {"admin": "administrador", "editor": "editor", "viewer": "leitor", "member": "membro"},
	"zh": {"admin": "管理员", "editor": "编辑者", "viewer": "查看者", "member": "成员"},
	"nl": {"admin": "beheerder", "editor": "bewerker", "viewer": "lezer", "member": "lid"},
	"tr": {"admin": "yönetici", "editor": "düzenleyici", "viewer": "izleyici", "member": "üye"},
}

// someone stands in for an inviter without a display name (the address is never shown).
var someone = map[string]string{"en": "Someone", "de": "Jemand", "fr": "Quelqu'un", "es": "Alguien", "it": "Qualcuno", "pt": "Alguém", "zh": "有人", "nl": "Iemand", "tr": "Birisi", "pl": "Ktoś"}

// LangFrom picks the first supported language of an Accept-Language header,
// honouring q values; English when none matches. A region or variant of a
// shipped language matches it (de-CH is de). Chinese is matched by script and
// region (localization spec): zh, zh-Hans, zh-CN, zh-SG and any zh tag in the
// Hans script are zh; zh-TW, zh-HK, zh-Hant and every other zh tag, and the
// other Chinese languages (cmn, yue), match nothing, so the next preference or
// English is used.
func LangFrom(header string) string {
	for _, e := range acceptEntries(header) {
		base, conf := e.tag.Base()
		if conf != language.Exact {
			continue
		}
		if b := base.String(); b == "zh" || e.zh {
			if simplifiedChinese(e.tag) {
				return "zh"
			}
		} else if slices.Contains(Languages, b) {
			return b
		}
	}
	return "en"
}

// simplifiedChinese reports whether a zh tag is Simplified Chinese: the Hans
// script, else the region CN or SG, else zh alone (as the web app decides).
func simplifiedChinese(tag language.Tag) bool {
	if script, conf := tag.Script(); conf == language.Exact {
		return script.String() == "Hans"
	}
	if region, conf := tag.Region(); conf == language.Exact {
		return region.String() == "CN" || region.String() == "SG"
	}
	return tag == language.Chinese
}

// AcceptLanguage lists the tags of an Accept-Language header by q value, header
// order among equals, without q=0 tags. Each entry is read on its own, so one
// it cannot read is skipped, not the whole header; parameters other than q
// are ignored, and q is matched in any case (RFC 9110).
func AcceptLanguage(header string) []language.Tag {
	entries := acceptEntries(header)
	out := make([]language.Tag, len(entries))
	for i, e := range entries {
		out[i] = e.tag
	}
	return out
}

// acceptEntry is one readable Accept-Language entry. zh records that it was
// written as a zh tag: x/text turns zh-cmn-Hans into cmn-Hans, which is still
// a zh tag for the localization spec.
type acceptEntry struct {
	tag language.Tag
	zh  bool
	q   float64
}

func acceptEntries(header string) []acceptEntry {
	var entries []acceptEntry
	for part := range strings.SplitSeq(header, ",") {
		name, params, _ := strings.Cut(part, ";")
		name = strings.TrimSpace(name)
		// ParseAcceptLanguage rather than Parse: it also knows the names some
		// clients send ("english", "deutsch").
		tags, _, err := language.ParseAcceptLanguage(name)
		if q, ok := weight(params); err == nil && len(tags) == 1 && ok && q > 0 {
			zh := len(name) > 2 && strings.EqualFold(name[:2], "zh") && (name[2] == '-' || name[2] == '_')
			entries = append(entries, acceptEntry{tags[0], zh, q})
		}
	}
	slices.SortStableFunc(entries, func(a, b acceptEntry) int { return cmp.Compare(b.q, a.q) })
	return entries
}

// weight is the q parameter of an Accept-Language entry, 1 without one; false
// when its value is not a number.
func weight(params string) (float64, bool) {
	for p := range strings.SplitSeq(params, ";") {
		key, value, _ := strings.Cut(p, "=")
		if strings.EqualFold(strings.TrimSpace(key), "q") {
			q, err := strconv.ParseFloat(strings.TrimSpace(value), 64)
			return q, err == nil
		}
	}
	return 1, true
}

// ErrHeader is a header value with a line break (header injection).
var ErrHeader = errors.New("mail: header value contains a line break")

// Render returns the subject and body of m for a server at origin.
func Render(m Message, origin string) (subject, body string, err error) {
	lang := m.Lang
	if _, ok := units[lang]; !ok {
		lang = "en"
	}
	name := string(m.Kind)
	if m.Kind == KindVerifySignup && m.Vars.Existing {
		name = "verify_signup_existing"
	}
	if m.Kind == KindRoutine && m.Vars.Routine != nil && m.Vars.Routine.Stop != "" {
		name = "routine_members"
	}
	t, ok := templates[name+"."+lang]
	if !ok {
		return "", "", fmt.Errorf("mail: no template for %s", name)
	}
	role := m.Vars.Role
	if r, ok := roleNames[lang][role]; ok {
		role = r
	}
	inviter := strings.TrimSpace(m.Vars.Inviter)
	if inviter == "" {
		inviter = someone[lang]
	}
	data := templateData{Origin: origin, Email: m.To, Link: m.Vars.Link, Expiry: formatExpiry(m.Vars.Expiry, lang),
		Inviter: inviter, Role: role}
	if m.Kind == KindDigest {
		data.digest = digestValues(m.Vars.Digest, lang)
	}
	if m.Kind == KindRoutine && m.Vars.Routine != nil {
		// The subject is a header: one line, whatever the routine wrote.
		subject := strings.Join(strings.Fields(m.Vars.Routine.Subject), " ")
		data.digest = map[string]string{"Routine": m.Vars.Routine.Name, "Subject": subject, "Text": m.Vars.Routine.Text, "Stop": m.Vars.Routine.Stop}
	}
	subject, body, _ = strings.Cut(data.execute(t), "\n")
	return strings.TrimSpace(subject), strings.TrimLeft(body, "\n"), nil
}

// Assemble builds the RFC 5322 message: plain text, quoted-printable, an
// encoded subject, a Message-ID on the origin's host and the headers that
// stop auto-replies.
func Assemble(from, to, subject, body, origin string, now time.Time) ([]byte, error) {
	for _, v := range []string{from, to, subject} {
		if strings.ContainsAny(v, "\r\n") {
			return nil, ErrHeader
		}
	}
	host := "localhost"
	if u, err := url.Parse(origin); err == nil && u.Hostname() != "" {
		host = u.Hostname()
	}
	var b bytes.Buffer
	h := func(k, v string) { b.WriteString(k + ": " + v + "\r\n") }
	h("From", from)
	h("To", to)
	h("Subject", mime.QEncoding.Encode("utf-8", subject))
	h("Date", now.Format(time.RFC1123Z))
	h("Message-ID", "<"+strings.ToLower(ids.Secret(16))+"@"+host+">")
	h("MIME-Version", "1.0")
	h("Content-Type", "text/plain; charset=utf-8")
	h("Content-Transfer-Encoding", "quoted-printable")
	h("Auto-Submitted", "auto-generated")
	h("X-Auto-Response-Suppress", "All")
	b.WriteString("\r\n")
	qp := quotedprintable.NewWriter(&b)
	if _, err := qp.Write([]byte(strings.ReplaceAll(strings.ReplaceAll(body, "\r\n", "\n"), "\n", "\r\n"))); err != nil {
		return nil, err
	}
	if err := qp.Close(); err != nil {
		return nil, err
	}
	return b.Bytes(), nil
}
