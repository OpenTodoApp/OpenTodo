# Design

## D1. Tokens, not a scanner

`HTMLToMarkdown` and `htmlToText` loop over `html.Tokenizer.Next`. Text tokens go to the writer (raw, so the email writer decodes entities as before; `xmp` and `plaintext` content is written as is); start, self-closing and end tags go to `mdWriter.start` and `end`; comments and doctypes are skipped. A dropped or hidden element is skipped by counting start and end tags of its name, as `skipElement` did, while the tokenizer keeps raw-text elements (`script`, `style`, `textarea`, `title` and the like) whole, so markup inside them never counts.

## D2. Where the old reading is kept

- A tag name is cut at its first character that cannot be in one, so `<b<i>` is still a `b` (the tokenizer would read the name `b<i`).
- A tag the end of the input cuts off is written as text, as the old scanner did for `Hello <a then nothing`. A quote that never closes therefore leaves the rest of the body as text, quote included, instead of the old second, quote-blind pass.

## D3. Differences on malformed markup

A differential fuzz in review (200,000 inputs) found 23,776 differences from the old email converter, all on malformed markup and mostly in line with browsers, in these classes: `xmp`/`plaintext` content, unclosed quotes, a bare `<!`, comment edge cases (`<!-->`, `--!>`), `<title>` content and `</` at the end. In each, except unclosed quotes (D2), the new output is what a browser shows. Well-formed markup gives the old output, pinned by the golden tests.

## D4. Size and memory

`x/net/html` adds about 32 KiB to the binary (measured in the pull request). The tokenizer holds one token at a time; inputs stay bounded by the message and import limits, and hostile inputs stay linear (`TestHTMLToMarkdownLinearOnHostileInput`).
