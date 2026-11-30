package importer

import "testing"

// TestHTMLToTextGoldens pins the tokenizer-driven plain-text walk of Microsoft
// To Do bodies. Every want in the first part is what the regular expressions it
// replaced produced for the same input; the rest is malformed markup that now
// follows the HTML tokenizer's rules.
func TestHTMLToTextGoldens(t *testing.T) {
	for _, c := range []struct{ in, want string }{
		{"<html><head><style>p{}</style></head><body><div>Buy milk</div><div>and bread</div></body></html>", "Buy milk\nand bread"},
		{"<ul><li>one</li><li>two<ul><li>nested</li></ul></li></ul><ol><li>first</li></ol>", "- one\n- two\n- nested\n\n- first"},
		{"<p>a &amp; b &lt;c&gt; &#8217; &nbsp;x</p>", "a & b <c> ’ \u00a0x"},
		{"line<br>two<br/>three<br />four", "line\ntwo\nthree\nfour"},
		{"<h1>T</h1><p>para</p><table><tr><td>a</td><td>b</td></tr><tr><td>c</td></tr></table>", "T\npara\nab\nc"},
		{"<script>alert(\"<p>x</p>\")</script>text<style>p{color:red}", "text"},
		{"text<!-- open", "text"},
		{"<!-- a > b -->kept", "kept"},
		{"<p>unclosed <b>bold", "unclosed bold"},
		{"<template><p>t</p></template>shown", "shown"},
		{"<font face=\"Calibri\"><span style=\"font-size:11pt\">Call <a href=\"https://x\">Bob</a></span></font><o:p></o:p>", "Call Bob"},
		{"<HEAD><TITLE>x</TITLE></HEAD><BODY><P>Upper</P></BODY>", "Upper"},
		// Malformed markup, read as browsers read it.
		{"<xmp><b>kept</b> &amp;</xmp> after", "<b>kept</b> &amp; after"},
		{"<noembed>fallback</noembed>shown", "shown"},
		{"<textarea>typed</textarea><iframe>frame</iframe><noscript>ns</noscript>shown", "shown"},
		{`a <a href="x>text`, `a <a href="x>text`}, // a tag the end cuts off is text
		{"a <! b", "a"},
		{"a <!-->b", "a b"},
	} {
		if got := htmlToText(c.in); got != c.want {
			t.Errorf("htmlToText(%q)\n got %q\nwant %q", c.in, got, c.want)
		}
	}
	// A stray "<" is text, as in a browser; the old pattern took it to the next
	// ">" and dropped what was between.
	if got := htmlToText("<div>a < b<span>c</span></div>"); got != "a < bc" {
		t.Errorf("stray <: %q", got)
	}
}
