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
	// The request kinds (OpenSpec change desk-forms, design D8), each sent only
	// to a desk request's requester, who has no account: the link that
	// confirms a submission (no content), and the received, public reply and
	// resolved messages, which carry only what the request page shows.
	KindRequestConfirm  Kind = "request_confirm"
	KindRequestReceived Kind = "request_received"
	KindRequestReply    Kind = "request_reply"
	KindRequestResolved Kind = "request_resolved"
)

// Kinds lists every kind.
var Kinds = []Kind{KindVerifySignup, KindPasswordReset, KindInvitation, KindProjectInvite, KindWorkspaceInvite, KindTest, KindDigest, KindEmailChange, KindEmailChangeNotice, KindMemberInvitation, KindRoutine,
	KindRequestConfirm, KindRequestReceived, KindRequestReply, KindRequestResolved}

// carriesContent marks kinds that include entity content and must never be
// built for an account with end-to-end encryption (design D8): the weekly
// digest of `stats-and-review` (task and project names) and a routine's email.
var carriesContent = map[Kind]bool{KindDigest: true, KindRoutine: true,
	KindRequestReceived: true, KindRequestReply: true, KindRequestResolved: true}

// RoutineVars are a routine email's values (KindRoutine only): the routine's
// name and the step's subject and text, as the user's routine produced them.
// Stop is the member's stop link of an Email project members message
// (routines-shared-email); it selects the routine_members variant.
type RoutineVars struct {
	Name, Subject, Text string
	Stop                string
}

// RequestVars are a request email's values (the request kinds but
// request_confirm): the request's title and, for request_reply, the public
// reply's text, nothing the request page does not show.
type RequestVars struct {
	Title, Text string
}

// Languages are the supported message languages, English first.
var Languages = []string{"en", "de", "fr", "es", "it", "pt", "zh", "nl", "tr", "pl", "ca", "ru", "sv", "uk"}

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
	// Request holds a request email's text; Link is then the request page.
	Request *RequestVars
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
	// Owner is the desk owner whose form or team caused a request kind: their
	// desks share one hourly cap (RequestOwnerLimit).
	Owner string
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

// requestKnown are the variables only request templates may use.
var requestKnown = map[string]bool{"Title": true, "Text": true}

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
		isRequest := strings.HasPrefix(name, "request_")
		text := placeholder.ReplaceAllStringFunc(string(raw), func(m string) string {
			field := placeholder.FindStringSubmatch(m)[1]
			if !known[field] && !(isDigest && digestKnown[field]) && !(isRoutine && routineKnown[field]) && !(isRequest && requestKnown[field]) {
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
	// Abbreviations avoid splitting Ukrainian plurals into only one/many.
	"uk": {{"год", "год"}, {"дн.", "дн."}},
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
	"ca": {{"hora", "hores"}, {"dia", "dies"}},
	"ru": {{"ч", "ч"}, {"дн.", "дн."}},
	"sv": {{"timme", "timmar"}, {"dag", "dagar"}},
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
	"uk": {"admin": "адміністратор", "editor": "редактор", "viewer": "читач", "member": "учасник"},
	"en": {"admin": "admin", "editor": "editor", "viewer": "viewer", "member": "member"},
	"de": {"admin": "Admin", "editor": "Bearbeiter", "viewer": "Betrachter", "member": "Mitglied"},
	"fr": {"admin": "administrateur", "editor": "éditeur", "viewer": "lecteur", "member": "membre"},
	"es": {"admin": "administrador", "editor": "editor", "viewer": "lector", "member": "miembro"},
	"it": {"admin": "amministratore", "editor": "editor", "viewer": "lettore", "member": "membro"},
	"pt": {"admin": "administrador", "editor": "editor", "viewer": "leitor", "member": "membro"},
	"zh": {"admin": "管理员", "editor": "编辑者", "viewer": "查看者", "member": "成员"},
	"nl": {"admin": "beheerder", "editor": "bewerker", "viewer": "lezer", "member": "lid"},
	"tr": {"admin": "yönetici", "editor": "düzenleyici", "viewer": "izleyici", "member": "üye"},
	"ca": {"admin": "administrador", "editor": "editor", "viewer": "lector", "member": "membre"},
	"ru": {"admin": "администратор", "editor": "редактор", "viewer": "читатель", "member": "участник"},
	"sv": {"admin": "admin", "editor": "redigerare", "viewer": "läsare", "member": "medlem"},
}

// someone stands in for an inviter without a display name (the address is never shown).
var someone = map[string]string{"en": "Someone", "de": "Jemand", "fr": "Quelqu'un", "es": "Alguien", "it": "Qualcuno", "pt": "Alguém", "zh": "有人", "nl": "Iemand", "tr": "Birisi", "pl": "Ktoś", "ca": "Algú", "ru": "Кто-то", "sv": "Någon", "uk": "Хтось"}

// langTag is the shipped language of one lowercase Accept-Language tag, as the
// web app resolves it (web/src/lib/i18n/locale.ts resolveLanguage): the primary
// subtag, and for zh only Simplified Chinese.
func langTag(tag string) string {
	primary, _, _ := strings.Cut(strings.ReplaceAll(tag, "_", "-"), "-")
	if primary == "zh" {
		if simplifiedChineseTag(tag) {
			return "zh"
		}
		return ""
	}
	return primary
}

// simplifiedChineseTag is the web app's isSimplifiedChineseTag
// (simplified-chinese D2): zh, zh-Hans, zh-CN, zh-SG and any zh tag in the
// Hans script; Traditional tags and unknown regions are not simplified.
func simplifiedChineseTag(tag string) bool {
	parts := strings.FieldsFunc(tag, func(r rune) bool { return r == '-' || r == '_' })
	if len(parts) == 0 || parts[0] != "zh" || slices.Contains(parts, "hant") {
		return false
	}
	if len(parts) > 1 && (parts[1] == "tw" || parts[1] == "hk" || parts[1] == "mo") {
		return false
	}
	if slices.Contains(parts, "hans") || len(parts) == 1 {
		return true
	}
	return parts[1] == "cn" || parts[1] == "sg"
}

// LangFrom picks the first supported language of an Accept-Language header,
// honouring q values; English when none matches.
func LangFrom(header string) string {
	for _, tag := range AcceptLanguage(header) {
		// The listed entry, never the header's text: nothing a client sent
		// reaches a message.
		if i := slices.Index(Languages, langTag(tag)); i >= 0 {
			return Languages[i]
		}
	}
	return Languages[0]
}

// AcceptLanguage lists the lowercase tags of an Accept-Language header by q
// value, header order among equals, without q=0 tags. Q is read in any case
// (RFC 9110) and other parameters are ignored.
func AcceptLanguage(header string) []string {
	type pref struct {
		tag string
		q   float64
	}
	var prefs []pref
	for part := range strings.SplitSeq(header, ",") {
		fields := strings.Split(part, ";")
		tag := strings.ToLower(strings.TrimSpace(fields[0]))
		if tag == "" {
			continue
		}
		q := 1.0
		for _, f := range fields[1:] {
			key, value, _ := strings.Cut(f, "=")
			if strings.EqualFold(strings.TrimSpace(key), "q") {
				if n, err := strconv.ParseFloat(strings.TrimSpace(value), 64); err == nil {
					q = n
				}
			}
		}
		if q > 0 {
			prefs = append(prefs, pref{tag, q})
		}
	}
	slices.SortStableFunc(prefs, func(a, b pref) int { return cmp.Compare(b.q, a.q) })
	tags := make([]string, len(prefs))
	for i, p := range prefs {
		tags[i] = p.tag
	}
	return tags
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
	if m.Vars.Request != nil && strings.HasPrefix(string(m.Kind), "request_") {
		// The title reaches the subject, a header: one line.
		data.digest = map[string]string{"Title": strings.Join(strings.Fields(m.Vars.Request.Title), " "), "Text": m.Vars.Request.Text}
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
