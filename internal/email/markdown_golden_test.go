package email

import "testing"

// TestHTMLToMarkdownGoldens pins the output of the tokenizer-driven converter on
// well-formed and hostile HTML: unclosed tags, script and style, entities,
// nested lists, hidden elements, comments and broken quotes. Every want in the
// first list is what the hand-written scanner it replaced produced for the same
// input; the second list is malformed markup that now follows the HTML
// tokenizer's rules, as browsers read it.
func TestHTMLToMarkdownGoldens(t *testing.T) {
	for _, c := range []struct{ in, want string }{
		{"<p>Hello <b>world</b> and <i>you</i></p><p>Second &amp; last</p>", "Hello **world** and _you_\n\nSecond & last"},
		{"<ul><li>one<li>two<ul><li>two.a</li><li>two.b<ol><li>deep</li></ol></li></ul></li><li>three</li></ul>after", "- one\n- two\n  - two.a\n  - two.b\n    1. deep\n- three\n\nafter"},
		{"<ol><li>first</li><li>second</li></ol>", "1. first\n2. second"},
		{"<p>unclosed <b>bold <i>and italic", "unclosed **bold _and italic_**"},
		{"<div>no end <span>at all", "no end at all"},
		{"Hello <b>world</b> and <a then nothing", "Hello **world** and <a then nothing"},
		{"<a href=\"https://x.example/a\">link <b>bold</a> after", "[link **bold**](https://x.example/a) after"},
		{"<p>before</p><script>alert(\"<p>x</p>\")</script><style>p { color: red }</style><p>after</p>", "before\n\nafter"},
		{"<SCRIPT type=\"text/javascript\">document.write('<b>no</b>')</SCRIPT>visible", "visible"},
		{"<p>x</p><script>never closed <b>", "x"},
		{"<p>&lt;b&gt;not bold&lt;/b&gt; &amp;amp; &copy; &#8217; &#x2014; &nbsp;space &bogus; &amp</p>", "<b>not bold</b> &amp; © ’ — space &bogus; &"},
		{"<p>5 < 6 and 7 > 3, a<b c</p>", "5 < 6 and 7 > 3, a"},
		{"<div style=\"display:none\">preview</div><div hidden>also</div><span style=\"mso-hide:all\">x</span>shown", "shown"},
		{"<div style=\"display:none\">a<div>nested</div>b</div>c", "c"},
		{"<!-- comment <b>x</b> -->text<!-- open", "text"},
		{"<!DOCTYPE html><html><head><title>T</title><meta charset=\"utf-8\"></head><body><h1>Title</h1><p>Body</p></body></html>", "# Title\n\nBody"},
		{"<table><tr><td>a</td><td>b</td></tr><tr><td>c</td></tr></table>", "a b\nc"},
		{"<pre>  code\n  more</pre>", "code\nmore"},
		{"<p>*stars* _under_ [brackets] `tick` \\back</p>", "\\*stars\\* \\_under\\_ \\[brackets\\] \\`tick\\` \\\\back"},
		{"<p>1. not a list</p><p># not a heading</p><p>- not an item</p>", "1\\. not a list\n\n\\# not a heading\n\n\\- not an item"},
		{"<a href=\"javascript:alert(1)\">bad</a> <a href=\"https://ok.example/\">https://ok.example/</a>", "bad [ok.example](https://ok.example/)"},
		{"<a href=\"https://x.example\"><img alt=\"Logo\" src=\"l.png\"></a>", "[Logo](https://x.example)"},
		{"<b><i><s>all</s></i></b> <strong>s</strong> <em>e</em> <del>d</del>", "**_~~all~~_** **s** _e_ ~~d~~"},
		{"<a x='\"'>q</a>", "q"},
		{"<a href=\"https://x.example/a\" title='it\"s'>t</a>", "[t](https://x.example/a)"},
		{"<P CLASS=x>Upper <B>case</B></P>", "Upper **case**"},
		{"<div><br></div><div>after gap</div>", "after gap"},
		{"line<br>break<br/>again", "line\nbreak\nagain"},
		{"<h2>T</h2><hr><blockquote>q</blockquote>", "## T\n\nq"},
		{"<p>a</b></i></a></li></ul>b</p>", "ab"},
		// Read as browsers read them, where the old scanner differed.
		{"<xmp><b>not bold</b> &amp; *x*</xmp> after", "<b>not bold</b> &amp; \\*x\\* after"},
		{"<plaintext><b>raw</b> &amp; to the end", "<b>raw</b> &amp; to the end"},
		{"<noembed><p>fallback</p></noembed>shown", "shown"},
		{"<noframes>old browsers</noframes>shown", "shown"},
		{"<textarea>typed <b>text</b></textarea>shown", "shown"},
		{"a <! b", "a"},
		{"a <!> b", "a b"},
		{"a <!-->b", "a b"},
		{"a <!-- x --!>b", "a b"},
		{`<a href="https://first.example" href="https://second.example">dup</a>`, "[dup](https://first.example)"},
		{`x <a x="y>text`, `x <a x="y>text`}, // a tag the end cuts off is text, its quote kept
		{"x <a x='y", "x <a x='y"},
		{"a </", "a </"},
		{"<title>T &amp; <b>x</b></title>body", "body"},
	} {
		if got := HTMLToMarkdown(c.in); got != c.want {
			t.Errorf("HTMLToMarkdown(%q)\n got %q\nwant %q", c.in, got, c.want)
		}
	}
}
