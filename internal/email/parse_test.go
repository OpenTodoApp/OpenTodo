package email

import (
	"bytes"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
	"unicode/utf8"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

func fixture(t *testing.T, name string) []byte {
	t.Helper()
	b, err := os.ReadFile(filepath.Join("testdata", name))
	if err != nil {
		t.Fatal(err)
	}
	return b
}

func TestParseMessage(t *testing.T) {
	cases := []struct {
		file        string
		title       string
		from        string
		messageID   string
		contains    []string
		notContains []string
		attachments []Attachment
	}{
		{
			file: "plain.eml", title: "Call the plumber", from: "alice@example.org", messageID: "<plain-1@example.org>",
			contains:    []string{"can you call the plumber before Friday? The number is 555-0100.\n\nThanks\nAlice"},
			notContains: []string{"\n\n\n", "Attachments:"},
		},
		{
			file: "html_only.eml", title: "This week: café openings ☕", from: "news@news.example.net",
			contains: []string{
				"Café openings",
				"Three new places opened this week & one closed.",
				"# Café openings\n\nThree new places opened this week & one closed.\n\n- North – espresso bar\n- South",
				"Read more: [full article](https://news.example.net/cafes?id=7)\nOr visit [news.example.net](https://news.example.net/)",
				"<script> stays text",
			},
			notContains: []string{"alert", "color: red", "Newsletter", "tracking comment", "<p>", "<h1>", "pixel.gif"},
		},
		{
			file: "multipart_pdf.eml", title: "Invoice 2026-10", from: "joerg@example.org", messageID: "<CAF=pdf-1@mail.example.org>",
			contains: []string{
				"Please pay the invoice by the end of the month. Grüße, Jörg",
				"Total: 120,00 €",
				"Attachments:\n- invoice-2026-10.pdf (136 B)\n- résumé.png (8 B)",
			},
			notContains: []string{"<p>"},
			attachments: []Attachment{{"invoice-2026-10.pdf", 136}, {"résumé.png", 8}},
		},
		{
			file: "no_subject.eml", title: "Buy milk and eggs", from: "bob@example.org",
			contains: []string{"Buy milk and eggs\nAnd bread"},
		},
		{
			file: "forwarded_attachment.eml", title: "Tickets for Köln 🎟", from: "alice@example.org",
			contains: []string{
				"See below.\n\n---------- Forwarded message ----------\nFrom: Events <tickets@events.example>",
				"Subject: Your tickets",
				"Concert on 2026-11-02, doors 19:30. Seats 12 and 13.",
				"Attachments:\n- tickets.pdf (9 B)",
			},
		},
	}
	for _, tc := range cases {
		t.Run(tc.file, func(t *testing.T) {
			raw := fixture(t, tc.file)
			for _, variant := range []struct {
				name string
				raw  []byte
			}{{"lf", raw}, {"crlf", bytes.ReplaceAll(raw, []byte("\n"), []byte("\r\n"))}} {
				p, err := Parse(variant.raw)
				if err != nil {
					t.Fatalf("%s: %v", variant.name, err)
				}
				if p.Title != tc.title {
					t.Errorf("%s: title = %q, want %q", variant.name, p.Title, tc.title)
				}
				if p.From != tc.from {
					t.Errorf("%s: from = %q, want %q", variant.name, p.From, tc.from)
				}
				if tc.messageID != "" && p.MessageID != tc.messageID {
					t.Errorf("%s: message id = %q", variant.name, p.MessageID)
				}
				for _, s := range tc.contains {
					if !strings.Contains(p.Description, s) {
						t.Errorf("%s: description lacks %q:\n%s", variant.name, s, p.Description)
					}
				}
				for _, s := range tc.notContains {
					if strings.Contains(p.Description, s) {
						t.Errorf("%s: description contains %q:\n%s", variant.name, s, p.Description)
					}
				}
				if tc.attachments != nil && !equalAttachments(p.Attachments, tc.attachments) {
					t.Errorf("%s: attachments = %+v", variant.name, p.Attachments)
				}
			}
		})
	}
}

func equalAttachments(a, b []Attachment) bool {
	if len(a) != len(b) {
		return false
	}
	for i := range a {
		if a[i] != b[i] {
			return false
		}
	}
	return true
}

func TestParseNoSubjectNoBody(t *testing.T) {
	p, err := Parse([]byte("From: x@example.org\nTo: todo+a@example.com\n\n"))
	if err != nil {
		t.Fatal(err)
	}
	if p.Title != NoSubject || p.Description != "" || !strings.HasPrefix(p.MessageID, "sha256:") {
		t.Fatalf("parsed = %+v", p)
	}
}

// A long message is kept whole as long as one synced value holds it (OpenSpec
// change email-body-limit, issue #161: it used to be cut at 16 KB).
func TestParseKeepsLongBody(t *testing.T) {
	body := strings.Repeat("äbcdefghij\n", 3600) // about 43 KB
	p, err := Parse([]byte("Subject: long\nContent-Type: text/plain; charset=utf-8\n\n" + body))
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(p.Description, TruncatedNote) || p.Description != strings.TrimSpace(body) {
		t.Fatalf("a %d byte body was not kept whole (%d bytes)", len(body), len(p.Description))
	}
}

// checkCut asserts d was cut with the note, at a rune boundary, as late as the limits allow.
func checkCut(t *testing.T, d string) {
	t.Helper()
	if !strings.Contains(d, TruncatedNote) {
		t.Fatalf("no truncation note: ...%q", d[len(d)-80:])
	}
	if !utf8.ValidString(d) || strings.ContainsRune(d, '\uFFFD') {
		t.Fatal("truncation split a rune")
	}
	enc, _ := json.Marshal(d)
	if len(enc) > opsync.MaxValueBytes || len(d) > maxEncryptableBytes {
		t.Fatalf("description is %d bytes, %d encoded", len(d), len(enc))
	}
	// Late: within a few runes of a limit.
	if len(enc) < opsync.MaxValueBytes-64 && len(d) < maxEncryptableBytes-64 {
		t.Fatalf("cut too early: %d bytes, %d encoded", len(d), len(enc))
	}
}

func TestDescriptionCutsAtTheValueLimit(t *testing.T) {
	atts := []Attachment{{Name: "report.pdf", Size: 2 << 20}, {Name: "photo.jpg", Size: 300 << 10}}
	// Multi-byte runes: the encrypted-size limit binds.
	d := description(strings.Repeat("äbc € 😀 defghij\n", 12000), atts)
	checkCut(t, d)
	if !strings.HasSuffix(d, "- photo.jpg (300.0 KiB)") {
		t.Fatalf("the attachment list is missing: ...%q", d[len(d)-120:])
	}
	// Characters JSON escapes into six bytes: the JSON limit binds.
	checkCut(t, description(strings.Repeat("<a href=\"x\">&\x01</a>\n", 8000), nil))
}

// The ops of a task from a very long message pass the server's validation.
func TestLongMessageOpsAreValid(t *testing.T) {
	body := strings.Repeat("Ein langer Absatz mit Umlauten: äöü, Zeichen <>&\"\\ und Emoji 😀.\n", 4000) // about 270 KB
	p, err := Parse([]byte("Subject: long\nContent-Type: text/plain; charset=utf-8\n\n" + body))
	if err != nil {
		t.Fatal(err)
	}
	checkCut(t, p.Description)
	for _, op := range taskOps("u1", p, time.Unix(1_760_000_000, 0), 1_760_000_000_000) {
		if err := opsync.Validate(op); err != nil {
			t.Fatalf("%s: %v", op.Field, err)
		}
	}
}

func TestParseRejectsHugeMessage(t *testing.T) {
	raw := append([]byte("Subject: x\n\n"), bytes.Repeat([]byte("a"), MaxMessageBytes)...)
	if _, err := Parse(raw); !errors.Is(err, ErrTooLarge) {
		t.Fatalf("err = %v", err)
	}
}

func TestParseWindows1252AndUnknownCharset(t *testing.T) {
	p, err := Parse([]byte("Subject: =?windows-1252?Q?=93Quotes=94_=96_dash?=\nContent-Type: text/plain; charset=x-unknown\n\nok \xff\n"))
	if err != nil {
		t.Fatal(err)
	}
	if p.Title != "“Quotes” – dash" {
		t.Fatalf("title = %q", p.Title)
	}
	if p.Description != "ok \uFFFD" {
		t.Fatalf("description = %q", p.Description)
	}
}

func TestStripSubjectPrefixes(t *testing.T) {
	for in, want := range map[string]string{
		"Re: Fwd: RE[2]: hello":   "hello",
		"AW: WG: Termin":          "Termin",
		"Fw:Report":               "Report",
		"SV: VS: Möte":            "Möte",
		"Reply all: keep":         "Reply all: keep",
		"Recipe: soup":            "Recipe: soup",
		"  fwd :  spaced  ":       "spaced",
		"Re: ":                    "",
		"Tr: RV: Antw: Odp: x":    "x",
		"Regarding: no prefix":    "Regarding: no prefix",
		"re(3): counted":          "counted",
		"[list] Re: tag kept":     "[list] Re: tag kept",
		"Fwd: Fwd: Fwd: deep one": "deep one",
	} {
		if got := StripSubjectPrefixes(in); got != want {
			t.Errorf("StripSubjectPrefixes(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestHTMLToMarkdownDropsActiveContent(t *testing.T) {
	got := HTMLToMarkdown(`<div onclick="steal()">Hi<SCRIPT type="x">document.cookie</SCRIPT><a href="javascript:alert(1)">click</a><iframe src="https://evil.example">x</iframe></div>`)
	if got != "Hiclick" {
		t.Fatalf("got %q", got)
	}
}

// A newsletter (issue #9 report): the HTML part becomes notes Markdown with its
// headings, lists and links, without the hidden preview text, its invisible
// filler or the plain part's spelled-out tracking links. The golden file is
// also read by web/src/lib/emailNotes.test.ts with the notes parser.
func TestParseNewsletterAsMarkdown(t *testing.T) {
	p, err := Parse(fixture(t, "newsletter.eml"))
	if err != nil {
		t.Fatal(err)
	}
	golden := filepath.Join("testdata", "newsletter.md")
	if os.Getenv("UPDATE_GOLDEN") != "" {
		if err := os.WriteFile(golden, []byte(p.Description+"\n"), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	want, err := os.ReadFile(golden)
	if err != nil {
		t.Fatal(err)
	}
	if p.Description+"\n" != string(want) {
		t.Fatalf("description differs from %s:\n%s", golden, p.Description)
	}
	for _, bad := range []string{"<https", "\u034f", "\u200c", "This week: desktop updates", "javascript", "logo.png", "color:red"} {
		if strings.Contains(p.Description, bad) {
			t.Errorf("description contains %q", bad)
		}
	}
}

func TestHTMLToMarkdownStructure(t *testing.T) {
	for _, c := range []struct{ in, want string }{
		// Gmail: a div per line, an empty div between paragraphs.
		{`<div>Hi Ana,</div><div><br></div><div>see you at 5.</div><div>Ben</div>`, "Hi Ana,\n\nsee you at 5.\nBen"},
		{`<p>a <b> bold </b>word and <i></i>nothing</p>`, "a **bold** word and nothing"},
		{`<p># not a heading</p><p>- not a list</p><p>2) not ordered</p>`, `\# not a heading` + "\n\n" + `\- not a list` + "\n\n" + `2\) not ordered`},
		{`<p>[x] *y* _z_ ~w~ ` + "`c`" + `</p>`, `\[x\] \*y\* \_z\_ \~w\~ ` + "\\`c\\`"},
		{`<ol><li>one<ul><li>a</li><li>b</li></ul></li><li>two</li></ol><p>after</p>`, "1. one\n   - a\n   - b\n2. two\n\nafter"},
		{`<a href="https://e.com/a b">x <img alt="Logo"></a>`, "[x Logo](https://e.com/a%20b)"},
		{`<a href="https://example.org/"><img src="https://t.example/p.gif"></a>text`, "text"},
		{`<div style="DISPLAY: none"><div>hidden</div><span>too</span></div>shown`, "shown"},
		{`<p>unclosed <b>bold <a href="https://e.com">link`, "unclosed **bold [link](https://e.com)**"},
		{`a < b and c > d`, "a < b and c > d"},
		{`<pre>line 1
  line 2</pre>`, "line 1\nline 2"},
	} {
		if got := HTMLToMarkdown(c.in); got != c.want {
			t.Errorf("HTMLToMarkdown(%q)\n got %q\nwant %q", c.in, got, c.want)
		}
	}
}

// A message whose HTML part is a stub keeps its plain text.
func TestPlainWinsOverStubHTML(t *testing.T) {
	w := &walker{plain: []string{"The full text of the message, with every detail the sender wrote."}, html: []string{"<p>Hi</p>"}}
	if got := w.text(); !strings.HasPrefix(got, "The full text") {
		t.Fatalf("got %q", got)
	}
}

// GitHub issue 1309: Central European, Cyrillic and Greek mail decodes in
// subjects (encoded words) and bodies alike.
func TestParseSingleByteCharsets(t *testing.T) {
	for _, c := range []struct{ raw, title, body string }{
		{"Subject: =?windows-1250?Q?Test_=EC=9A=E8=F8=9E=FD=E1=ED=E9_=CC=8A=C8=D8=8E=DD=C1=CD=C9?=\nContent-Type: text/plain; charset=windows-1250\n\nP\xf8\xedli\x9a \x9elu\x9dou\xe8k\xfd k\xf9\xf2 \xfap\xecl \xef\xe1belsk\xe9 \xf3dy.\n", "Test ěščřžýáíé ĚŠČŘŽÝÁÍÉ", "Příliš žluťoučký kůň úpěl ďábelské ódy."},
		{"Subject: =?iso-8859-2?Q?Test_=EC=B9=E8=F8=BE=FD=E1=ED=E9_=CC=A9=C8=D8=AE=DD=C1=CD=C9?=\nContent-Type: text/plain; charset=iso-8859-2\n\nP\xf8\xedli\xb9 \xbelu\xbbou\xe8k\xfd k\xf9\xf2 \xfap\xecl \xef\xe1belsk\xe9 \xf3dy.\n", "Test ěščřžýáíé ĚŠČŘŽÝÁÍÉ", "Příliš žluťoučký kůň úpěl ďábelské ódy."},
		{"Subject: =?windows-1251?Q?=CF=F0=E8=E2=E5=F2=2C_=EC=E8=F0?=\nContent-Type: text/plain; charset=windows-1251\n\n\xd1\xfa\xe5\xf8\xfc \xe6\xe5 \xe5\xf9\xb8 \xfd\xf2\xe8\xf5 \xec\xff\xe3\xea\xe8\xf5 \xf4\xf0\xe0\xed\xf6\xf3\xe7\xf1\xea\xe8\xf5 \xe1\xf3\xeb\xee\xea.\n", "Привет, мир", "Съешь же ещё этих мягких французских булок."},
		{"Subject: =?koi8-r?Q?=F0=D2=C9=D7=C5=D4=2C_=CD=C9=D2?=\nContent-Type: text/plain; charset=koi8-r\n\n\xf3\xdf\xc5\xdb\xd8 \xd6\xc5 \xc5\xdd\xa3 \xdc\xd4\xc9\xc8 \xcd\xd1\xc7\xcb\xc9\xc8 \xc6\xd2\xc1\xce\xc3\xd5\xda\xd3\xcb\xc9\xc8 \xc2\xd5\xcc\xcf\xcb.\n", "Привет, мир", "Съешь же ещё этих мягких французских булок."},
		{"Subject: =?iso-8859-7?Q?=C3=E5=E9=DC_=F3=EF=F5?=\nContent-Type: text/plain; charset=iso-8859-7\n\n\xce\xe5\xf3\xea\xe5\xf0\xdc\xe6\xf9 \xf4\xe7\xed \xf8\xf5\xf7\xef\xf6\xe8\xfc\xf1\xe1 \xe2\xe4\xe5\xeb\xf5\xe3\xec\xdf\xe1.\n", "Γειά σου", "Ξεσκεπάζω την ψυχοφθόρα βδελυγμία."},
	} {
		p, err := Parse([]byte(c.raw))
		if err != nil {
			t.Fatal(err)
		}
		if p.Title != c.title || p.Description != c.body {
			t.Errorf("%.40s: title %q, description %q", c.raw, p.Title, p.Description)
		}
	}
	// Bytes a charset leaves undefined become U+FFFD; the result is valid UTF-8.
	if got := toUTF8("windows-1250", []byte{'a', 0x81, 'b'}); got != "a\uFFFDb" {
		t.Fatalf("undefined byte = %q", got)
	}
}

// Japanese, Chinese and Korean mail decodes in subjects and bodies alike
// (email-cjk-charsets); the bytes are what each charset's mail clients send.
func TestParseCJKCharsets(t *testing.T) {
	for _, c := range []struct{ raw, title, body string }{
		{"Subject: =?ISO-2022-JP?B?GyRCMnE1RCRON28bKEI=?=\nContent-Type: text/plain; charset=iso-2022-jp\n\n\x1b$BL@F|$N2q5D$O8a8e;0;~$+$i$G$9!#;qNA$r;}$C$F$-$F$/$@$5$$!#\x1b(B\n", "会議の件", "明日の会議は午後三時からです。資料を持ってきてください。"},
		{"Subject: =?SHIFT_JIS?B?jKmQz4+R?=\nContent-Type: text/plain; charset=shift_jis\n\n\x82\xa8\x90\xa2\x98b\x82\xc9\x82\xc8\x82\xc1\x82\xc4\x82\xa8\x82\xe8\x82\xdc\x82\xb7\x81B\x8c\xa9\x90\xcf\x8f\x91\x82\xf0\x93Y\x95t\x82\xa2\x82\xbd\x82\xb5\x82\xdc\x82\xb7\x81B\n", "見積書", "お世話になっております。見積書を添付いたします。"},
		{"Subject: =?EUC-JP?B?zb3E6g==?=\nContent-Type: text/plain; charset=euc-jp\n\n\xcd\xe8\xbd\xb5\xa4\xce\xcd\xbd\xc4\xea\xa4\xf2\xb3\xce\xc7\xa7\xa4\xb7\xa4\xc6\xa4\xaf\xa4\xc0\xa4\xb5\xa4\xa4\xa1\xa3\n", "予定", "来週の予定を確認してください。"},
		{"Subject: =?GB2312?B?u+HS6c2o1qo=?=\nContent-Type: text/plain; charset=gb2312\n\n\xc3\xf7\xcc\xec\xcf\xc2\xce\xe7\xc8\xfd\xb5\xe3\xbf\xaa\xbb\xe1\xa3\xac\xc7\xeb\xd7\xbc\xca\xb1\xb2\xce\xbc\xd3\xa1\xa3\n", "会议通知", "明天下午三点开会，请准时参加。"},
		{"Subject: =?GBK?B?sajP+rWl?=\nContent-Type: text/plain; charset=gbk\n\n\xc7\xeb\xd4\xda\xd6\xdc\xce\xe5\xd6\xae\xc7\xb0\xcc\xe1\xbd\xbb\xb1\xa8\xcf\xfa\xb5\xa5\xa1\xa3\n", "报销单", "请在周五之前提交报销单。"},
		{"Subject: =?BIG5?B?t3zEsw==?=\nContent-Type: text/plain; charset=big5\n\n\xbd\xd0\xbdT\xbb{\xa4U\xb6g\xaa\xba\xb7|\xc4\xb3\xae\xc9\xb6\xa1\xa1C\n", "會議", "請確認下週的會議時間。"},
		{"Subject: =?EUC-KR?B?yLjAxyC+yLO7?=\nContent-Type: text/plain; charset=euc-kr\n\n\xb3\xbb\xc0\xcf \xbf\xc0\xc8\xc4 \xbc\xbc \xbd\xc3\xbf\xa1 \xc8\xb8\xc0\xc7\xb0\xa1 \xc0\xd6\xbd\xc0\xb4\xcf\xb4\xd9.\n", "회의 안내", "내일 오후 세 시에 회의가 있습니다."},
	} {
		p, err := Parse([]byte(c.raw))
		if err != nil {
			t.Fatal(err)
		}
		if p.Title != c.title || p.Description != c.body {
			t.Errorf("%.60s: title %q, description %q", c.raw, p.Title, p.Description)
		}
	}
}

// Every label the hand-written tables read before still decodes, through an
// alias where the WHATWG Encoding standard does not list it.
func TestCharsetLabelsKept(t *testing.T) {
	for label, want := range map[string]string{
		"iso-8859-1": "é", "iso8859-1": "é", "latin1": "é", "latin-1": "é", "l1": "é", "iso_8859-1": "é",
		"windows-1252": "é", "cp1252": "é", "x-cp1252": "é", "us-ascii": "é", "ascii": "é", "ansi_x3.4-1968": "é",
		"iso-8859-15": "é", "iso8859-15": "é", "latin9": "é", "latin-9": "é",
		"windows-1250": "é", "cp1250": "é", "x-cp1250": "é", "iso-8859-2": "é", "iso8859-2": "é",
		"iso_8859-2": "é", "latin2": "é", "latin-2": "é", "l2": "é",
		"windows-1251": "й", "cp1251": "й", "x-cp1251": "й", "iso-8859-5": "щ", "iso8859-5": "щ",
		"iso_8859-5": "щ", "cyrillic": "щ", "koi8-r": "И", "koi8r": "И", "koi8-u": "И", "koi8u": "И",
		"windows-1253": "ι", "cp1253": "ι", "iso-8859-7": "ι", "iso8859-7": "ι", "iso_8859-7": "ι", "greek": "ι",
		"windows-1254": "é", "cp1254": "é", "iso-8859-9": "é", "iso8859-9": "é", "iso_8859-9": "é",
		"latin5": "é", "l5": "é", "windows-1257": "é", "cp1257": "é", "iso-8859-13": "é",
		"iso8859-13": "é", "latin7": "é", "iso-8859-16": "é", "iso8859-16": "é", "latin10": "é",
	} {
		if got := toUTF8(label, []byte{0xe9}); got != want {
			t.Errorf("%s: 0xE9 = %q, want %q", label, got, want)
		}
	}
	// UTF-8 labelled US-ASCII stays UTF-8, under each of its names (glibc, cron
	// and mail write ANSI_X3.4-1968); an unknown label reads as UTF-8.
	for _, label := range []string{"us-ascii", "ascii", "ANSI_X3.4-1968"} {
		if got := toUTF8(label, []byte("caf\xc3\xa9")); got != "café" {
			t.Errorf("UTF-8 as %s = %q", label, got)
		}
	}
	// Microsoft's code page names for the CJK charsets are aliases.
	for label, c := range map[string]struct{ in, want string }{
		"cp932": {"\x8c\xa9\x90\xcf\x8f\x91", "見積書"},
		"cp936": {"\xb1\xa8\xcf\xfa\xb5\xa5", "报销单"},
		"cp949": {"\xc8\xb8\xc0\xc7", "회의"},
		"cp950": {"\xb7|\xc4\xb3", "會議"},
	} {
		if got := toUTF8(label, []byte(c.in)); got != c.want {
			t.Errorf("%s = %q, want %q", label, got, c.want)
		}
	}
	if got := toUTF8("x-unknown", []byte("caf\xc3\xa9 \xff")); got != "café \uFFFD" {
		t.Errorf("unknown label = %q", got)
	}
}
