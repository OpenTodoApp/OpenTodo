# Proposal

## Why

Two hand-written HTML readers turn markup into text: the email converter (`internal/email/markdown.go`: a tag regex, `tagEnd`, `parseTag`, `skipElement` and a scan loop; also used by the Vikunja import) and the Microsoft To Do import (`internal/importer/profile_mstodo.go`: six regular expressions). They read malformed markup differently from browsers and from each other, and each keeps its own list of elements to drop. The To Do one loses text: `<[^>]*>` takes a stray `<` to the next `>`, so `a < b <i>c</i>` imports as `a c`.

`golang.org/x/net/html` (BSD-3, the Go team, already in `go.sum` through `x/crypto`, fuzzed upstream) has the HTML5 tokenizer browsers follow.

## What Changes

- **Both readers walk the tokenizer's tokens.** The email Markdown writer (`mdWriter`) and the input limits stay; the output for well-formed markup is unchanged.
- **One drop list,** `email.Dropped` (head, title, style, script, template, noscript, noembed, noframes, iframe, object, svg, select, textarea), used by both. The To Do import now also drops the elements after `template` in that list, which it used to show as text.
- **Malformed markup follows the tokenizer's rules:** `xmp` and `plaintext` content is literal, a quote that never closes leaves the cut-off tag as text (its quote kept), a bare `<!` or `<!-->` is a comment, `<title>` content is RCDATA, `</` at the end stays text, and a repeated attribute keeps its first value.
- **To Do keeps the text after a stray `<`.**

Out of scope: the Markdown the email converter writes, and plain-text parts.

Advances no ROADMAP item.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `data-import`: Microsoft To Do attributes and dates: the body is read as browsers read HTML, with the shared drop list.

## Impact

- `internal/email/markdown.go`, `internal/importer/profile_mstodo.go`, new golden tests in `internal/email/markdown_golden_test.go` and `internal/importer/mstodo_html_test.go`.
- New direct dependency `golang.org/x/net` v0.62.0 (`html` and `html/atom` only); `go.sum` unchanged.
- No API, op or stored-data change; email-capture's requirement (headings, marks, lists, links, hidden elements) is unchanged.
