package importer

import (
	"bytes"
	"encoding/xml"
	"fmt"
	"io"
	"net/url"
	"strings"
	"time"

	"golang.org/x/net/html"
)

// Evernote's ENEX export (OpenSpec change notes-import, D2): one note per
// <note>, its ENML content written as Markdown, its tags as labels, its source
// URL as a link at the end. Attached files (resources) are counted, not
// imported. Other apps that export ENEX (Joplin, Apple Notes through an
// exporter) are read the same way.

const enexFormat = "enex"

type enexProfile struct{}

func (enexProfile) Name() string        { return enexFormat }
func (enexProfile) Description() string { return "Evernote export (.enex)" }

func (enexProfile) Detect(data []byte) bool {
	head := data[:min(len(data), 2048)]
	return bytes.Contains(head, []byte("<en-export"))
}

type enexNote struct {
	Title     string   `xml:"title"`
	Content   string   `xml:"content"`
	Created   string   `xml:"created"`
	Tags      []string `xml:"tag"`
	Resources []struct {
		Mime string `xml:"mime"`
	} `xml:"resource"`
	Attributes struct {
		SourceURL string `xml:"source-url"`
	} `xml:"note-attributes"`
}

func (enexProfile) Read(r io.Reader, opts Options) (*Parsed, error) {
	dec := xml.NewDecoder(r)
	dec.Strict = false
	dec.Entity = xml.HTMLEntity
	out := &Parsed{}
	ids := fallbackIDs{}
	files := 0
	for {
		tok, err := dec.Token()
		if err == io.EOF {
			break
		}
		if err != nil {
			return nil, &FileError{fmt.Sprintf("not a readable Evernote export: %v", err)}
		}
		start, ok := tok.(xml.StartElement)
		if !ok || start.Name.Local != "note" {
			continue
		}
		var n enexNote
		if err := dec.DecodeElement(&n, &start); err != nil {
			return nil, &FileError{fmt.Sprintf("not a readable Evernote export: %v", err)}
		}
		row := Row{Kind: KindNote, Line: len(out.Rows) + 1, Title: cutRunes(strings.TrimSpace(n.Title), 500)}
		row.SourceID = "enex:" + ids.id("note", n.Title, n.Created)
		if t, err := time.Parse("20060102T150405Z", strings.TrimSpace(n.Created)); err == nil {
			row.CreatedAt = t.UnixMilli()
		}
		text, crypt := enmlMarkdown(n.Content)
		if crypt {
			row.warn("encrypted text left out: Evernote encrypts it with a password of its own")
		}
		if src := strings.TrimSpace(n.Attributes.SourceURL); src != "" {
			if u, err := url.Parse(src); err == nil && (u.Scheme == "http" || u.Scheme == "https") && u.Host != "" {
				text = strings.TrimSpace(text + "\n\n[" + u.Host + "](" + src + ")")
			}
		}
		row.Description = text
		row.Labels = noteLabels(n.Tags, &row)
		files += len(n.Resources)
		out.Rows = append(out.Rows, row)
		if len(out.Rows) > MaxRows {
			return nil, ErrTooManyRows
		}
	}
	if len(out.Rows) == 0 {
		return nil, &FileError{"the Evernote export holds no notes"}
	}
	if files > 0 {
		out.Notes = append(out.Notes, fmt.Sprintf("%d attached %s (images, PDFs) not imported: a notes import brings the text", files, plural(files, "file", "files")))
	}
	return out, nil
}

// enmlMarkdown writes ENML (Evernote's XHTML) as Markdown: headings, paragraphs,
// emphasis, links, lists, checklists, quotes, code, rules and simple tables.
// Media and other markup are dropped; crypt reports encrypted text left out.
func enmlMarkdown(enml string) (string, bool) {
	doc, err := html.Parse(strings.NewReader(enml))
	if err != nil {
		return "", false
	}
	w := &enmlWriter{}
	w.blocks(doc)
	w.flush()
	return strings.TrimSpace(strings.Join(w.out, "\n\n")), w.crypt
}

type enmlWriter struct {
	out   []string
	line  strings.Builder
	crypt bool
}

func (w *enmlWriter) flush() {
	if s := strings.TrimSpace(w.line.String()); s != "" {
		w.out = append(w.out, s)
	}
	w.line.Reset()
}

func attr(n *html.Node, key string) string {
	for _, a := range n.Attr {
		if a.Key == key {
			return a.Val
		}
	}
	return ""
}

// blocks writes the block structure under n.
func (w *enmlWriter) blocks(n *html.Node) {
	for c := n.FirstChild; c != nil; c = c.NextSibling {
		if c.Type != html.ElementNode {
			if c.Type == html.TextNode {
				w.line.WriteString(collapse(c.Data))
			}
			continue
		}
		switch c.Data {
		case "h1", "h2", "h3", "h4", "h5", "h6":
			w.flush()
			w.line.WriteString(strings.Repeat("#", int(c.Data[1]-'0')) + " " + w.inline(c))
			w.flush()
		case "div", "p", "en-note", "body", "html", "section", "article", "center":
			if hasBlockChild(c) {
				w.flush()
				w.blocks(c)
				w.flush()
				continue
			}
			w.flush()
			w.line.WriteString(w.inline(c))
			w.flush()
		case "ul", "ol":
			w.flush()
			if lines := w.listLines(c, 0); len(lines) > 0 {
				w.out = append(w.out, strings.Join(lines, "\n"))
			}
		case "blockquote":
			w.flush()
			sub := &enmlWriter{}
			sub.blocks(c)
			sub.flush()
			w.crypt = w.crypt || sub.crypt
			var lines []string
			for l := range strings.SplitSeq(strings.Join(sub.out, "\n\n"), "\n") {
				lines = append(lines, strings.TrimRight("> "+l, " "))
			}
			w.out = append(w.out, strings.Join(lines, "\n"))
		case "pre":
			w.flush()
			w.out = append(w.out, "```\n"+strings.Trim(textOf(c), "\n")+"\n```")
		case "hr":
			w.flush()
			w.out = append(w.out, "---")
		case "table":
			w.flush()
			w.table(c)
		case "br":
			w.flush()
		case "head", "script", "style", "title":
		default:
			w.line.WriteString(w.inline(c))
		}
	}
}

// hasBlockChild reports whether a block element lies anywhere under n.
func hasBlockChild(n *html.Node) bool {
	for c := n.FirstChild; c != nil; c = c.NextSibling {
		if c.Type != html.ElementNode {
			continue
		}
		switch c.Data {
		case "div", "p", "ul", "ol", "table", "blockquote", "pre", "h1", "h2", "h3", "h4", "h5", "h6", "hr", "en-note", "body":
			return true
		}
		if hasBlockChild(c) {
			return true
		}
	}
	return false
}

// listLines writes a list, its nested lists indented under their items.
func (w *enmlWriter) listLines(n *html.Node, depth int) []string {
	todo := strings.Contains(strings.ReplaceAll(attr(n, "style"), " ", ""), "--en-todo:true")
	var lines []string
	i := 0
	for li := n.FirstChild; li != nil; li = li.NextSibling {
		if li.Type != html.ElementNode || li.Data != "li" {
			continue
		}
		i++
		marker := "- "
		if n.Data == "ol" {
			marker = fmt.Sprintf("%d. ", i)
		}
		if todo {
			marker = "- [ ] "
			if strings.Contains(strings.ReplaceAll(attr(li, "style"), " ", ""), "--en-checked:true") {
				marker = "- [x] "
			}
		}
		var text strings.Builder
		var nested []*html.Node
		for c := li.FirstChild; c != nil; c = c.NextSibling {
			if c.Type == html.ElementNode && (c.Data == "ul" || c.Data == "ol") {
				nested = append(nested, c)
				continue
			}
			text.WriteString(w.inlineNode(c))
		}
		lines = append(lines, strings.Repeat("  ", depth)+marker+strings.TrimSpace(text.String()))
		for _, sub := range nested {
			lines = append(lines, w.listLines(sub, depth+1)...)
		}
	}
	return lines
}

func (w *enmlWriter) table(n *html.Node) {
	var rows [][]string
	var walk func(*html.Node)
	walk = func(x *html.Node) {
		for c := x.FirstChild; c != nil; c = c.NextSibling {
			if c.Type == html.ElementNode && c.Data == "tr" {
				var cells []string
				for td := c.FirstChild; td != nil; td = td.NextSibling {
					if td.Type == html.ElementNode && (td.Data == "td" || td.Data == "th") {
						cells = append(cells, strings.ReplaceAll(strings.TrimSpace(w.inline(td)), "|", "\\|"))
					}
				}
				rows = append(rows, cells)
				continue
			}
			walk(c)
		}
	}
	walk(n)
	if len(rows) == 0 {
		return
	}
	var lines []string
	for i, r := range rows {
		lines = append(lines, "| "+strings.Join(r, " | ")+" |")
		if i == 0 {
			sep := make([]string, len(r))
			for j := range sep {
				sep[j] = "---"
			}
			lines = append(lines, "| "+strings.Join(sep, " | ")+" |")
		}
	}
	w.out = append(w.out, strings.Join(lines, "\n"))
}

// inline writes the inline content of n.
func (w *enmlWriter) inline(n *html.Node) string {
	var b strings.Builder
	for c := n.FirstChild; c != nil; c = c.NextSibling {
		b.WriteString(w.inlineNode(c))
	}
	return strings.TrimSpace(b.String())
}

func (w *enmlWriter) inlineNode(c *html.Node) string {
	if c.Type == html.TextNode {
		return collapse(c.Data)
	}
	if c.Type != html.ElementNode {
		return ""
	}
	wrap := func(mark string) string {
		if s := w.inline(c); s != "" {
			return mark + s + mark
		}
		return ""
	}
	switch c.Data {
	case "b", "strong":
		return wrap("**")
	case "i", "em":
		return wrap("*")
	case "s", "strike", "del":
		return wrap("~~")
	case "code":
		return wrap("`")
	case "a":
		text, href := w.inline(c), strings.TrimSpace(attr(c, "href"))
		if u, err := url.Parse(href); err == nil && (u.Scheme == "http" || u.Scheme == "https" || u.Scheme == "mailto") {
			if text == "" {
				text = href
			}
			return "[" + strings.NewReplacer("[", "", "]", "").Replace(text) + "](" + href + ")"
		}
		return text
	case "en-todo":
		// HTML parsing keeps <en-todo/> open: the text after it ends up inside it.
		box := "- [ ] "
		if attr(c, "checked") == "true" {
			box = "- [x] "
		}
		return box + w.inline(c)
	case "en-crypt":
		w.crypt = true
		return ""
	case "en-media", "img", "script", "style":
		return ""
	case "br":
		return " "
	default:
		return w.inline(c)
	}
}

func textOf(n *html.Node) string {
	var b strings.Builder
	var walk func(*html.Node)
	walk = func(x *html.Node) {
		if x.Type == html.TextNode {
			b.WriteString(x.Data)
		}
		if x.Type == html.ElementNode && (x.Data == "br" || x.Data == "div") && b.Len() > 0 {
			b.WriteString("\n")
		}
		for c := x.FirstChild; c != nil; c = c.NextSibling {
			walk(c)
		}
	}
	walk(n)
	return b.String()
}

// collapse folds runs of white space into one space, as HTML shows text.
func collapse(s string) string {
	f := strings.Fields(s)
	if len(f) == 0 {
		if s != "" {
			return " "
		}
		return ""
	}
	out := strings.Join(f, " ")
	if strings.TrimLeft(s, " \t\n\r") != s {
		out = " " + out
	}
	if strings.TrimRight(s, " \t\n\r") != s {
		out += " "
	}
	return out
}
