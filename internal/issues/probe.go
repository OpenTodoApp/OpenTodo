package issues

import (
	"errors"
	"strings"

	"golang.org/x/net/html"
)

// probed turns the answer of a one-item listing into CanReadIssues: a refused
// or missing listing means the token cannot read issues; any other failure is
// the check's error.
func probed(acc Account, err error) (Account, error) {
	var pe *Error
	switch {
	case err == nil:
		acc.CanReadIssues = true
	case errors.As(err, &pe) && (pe.Reason == ReasonUnauthorized || pe.Reason == ReasonNotFoundRemote):
	default:
		return acc, err
	}
	return acc, nil
}

// htmlText turns an HTML description (Azure DevOps, OpenProject's rendered
// text) into plain text: tags go, breaks and block ends become new lines and
// entities are decoded. The result is only ever stored as task notes.
func htmlText(s string) string {
	if !strings.Contains(s, "<") {
		return html.UnescapeString(s)
	}
	var b strings.Builder
	z := html.NewTokenizer(strings.NewReader(s))
	for {
		tt := z.Next()
		name, _ := z.TagName()
		switch {
		case tt == html.ErrorToken:
			return strings.TrimSpace(collapseBlank(b.String()))
		case tt == html.TextToken:
			b.Write(z.Text())
		case string(name) == "br", tt == html.EndTagToken && blockEnd[string(name)]:
			b.WriteByte('\n')
		case tt == html.StartTagToken && string(name) == "li":
			b.WriteString("\n- ")
		}
	}
}

var blockEnd = map[string]bool{"p": true, "div": true, "li": true, "ul": true, "ol": true, "h1": true, "h2": true, "h3": true, "h4": true, "tr": true, "pre": true, "blockquote": true}

func collapseBlank(s string) string {
	lines := strings.Split(s, "\n")
	out := lines[:0]
	blank := false
	for _, l := range lines {
		l = strings.TrimRight(l, " \t")
		if strings.TrimSpace(l) == "" {
			if blank {
				continue
			}
			blank = true
		} else {
			blank = false
		}
		out = append(out, l)
	}
	return strings.Join(out, "\n")
}
