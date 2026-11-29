package email

import (
	"bytes"
	"io"
	"strings"
	"unicode/utf8"

	"golang.org/x/text/encoding"
	"golang.org/x/text/encoding/htmlindex"
	"golang.org/x/text/encoding/unicode"
)

// charsetReader converts the charsets mime.WordDecoder does not know itself.
func charsetReader(charset string, r io.Reader) (io.Reader, error) {
	data, err := io.ReadAll(io.LimitReader(r, MaxMessageBytes))
	if err != nil {
		return nil, err
	}
	return strings.NewReader(toUTF8(charset, data)), nil
}

// aliases are mail charset labels the WHATWG Encoding standard does not list.
var aliases = map[string]string{
	"latin-1": "latin1", "latin-2": "latin2", "latin7": "iso-8859-13", "latin9": "iso-8859-15",
	"latin-9": "iso-8859-15", "latin10": "iso-8859-16", "iso8859-16": "iso-8859-16",
	"koi8r": "koi8-r", "koi8u": "koi8-u",
}

// toUTF8 decodes text in its charset as browsers do (WHATWG Encoding, through
// golang.org/x/text/encoding/htmlindex): the single-byte charsets, and Japanese,
// Chinese and Korean (Shift_JIS, EUC-JP, ISO-2022-JP, GBK, GB18030, Big5,
// EUC-KR). ISO-8859-1 and US-ASCII read as windows-1252, except that UTF-8
// labelled US-ASCII stays UTF-8. Anything else is taken as UTF-8 with invalid
// sequences replaced, so the result is always valid UTF-8.
func toUTF8(charset string, b []byte) string {
	label := strings.ToLower(strings.Trim(charset, `" `))
	if a, ok := aliases[label]; ok {
		label = a
	}
	enc, err := htmlindex.Get(label)
	ascii := label == "us-ascii" || label == "ascii"
	if err == nil && enc != encoding.Replacement && enc != unicode.UTF8 && !(ascii && utf8.Valid(b)) {
		if out, err := enc.NewDecoder().Bytes(b); err == nil {
			b = out
		}
	}
	if utf8.Valid(b) {
		return string(b)
	}
	return string(bytes.ToValidUTF8(b, []byte("�")))
}
