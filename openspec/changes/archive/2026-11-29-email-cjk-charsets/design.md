# Design

## D1. Decoding

`toUTF8(label, bytes)`: lower-case and unquote the label, look it up in `charsets`, and decode with that encoding's decoder. `charsets` lists, per encoding of `x/text/encoding` (`charmap`, `japanese`, `simplifiedchinese`, `traditionalchinese`, `korean`, `unicode`), the WHATWG labels (checked against `htmlindex` label by label) and thirteen mail labels the standard leaves out (`latin-2`, `koi8r`, `cp932`, `cp936`, `cp949`, `cp950` and others). It does not use `htmlindex` itself, which links all of `x/text/language` for a lookup table: about 100 KiB on the `cmd/opentodo` build (52,662,432 bytes with `htmlindex`, 52,555,936 with the table). `x-user-defined` is left out of the table on purpose: it is a browser-internal encoding no mail client sends, and it falls back to UTF-8 like an unknown label. UTF-8, the `replacement` labels (such as `iso-2022-kr`) and unknown labels keep the existing path: valid UTF-8 as it is, invalid sequences replaced by one `�`. UTF-8 bytes labelled `us-ascii`, `ascii` or `ANSI_X3.4-1968` (what glibc, cron and many mail tools write) stay UTF-8, as before. The result is always valid UTF-8, which `FuzzParse` checks.

`mime.WordDecoder` keeps its `CharsetReader`, so encoded-word subjects decode the same way as bodies.

## D2. What changes for existing input

Every label of the old tables decodes bytes 0xA0–0xFF as before (checked byte by byte against the old tables before they were deleted). Bytes 0x80–0x9F in ISO-8859-2, -5, -7, -13, -15 and -16 were C1 control codes and are now `�`; ISO-8859-9 reads them as windows-1254, as browsers do. KOI8-U differs at two bytes (KOI8-RU's Belarusian `ў`/`Ў` instead of box-drawing characters).

## D3. Size and memory

The CJK decoders carry their index tables; the binary growth is measured in the pull request. No runtime memory beyond static tables, no network calls, no new module.
