package email

import (
	"bytes"
	"io"
	"strings"
	"unicode/utf8"

	"golang.org/x/text/encoding"
	"golang.org/x/text/encoding/charmap"
	"golang.org/x/text/encoding/japanese"
	"golang.org/x/text/encoding/korean"
	"golang.org/x/text/encoding/simplifiedchinese"
	"golang.org/x/text/encoding/traditionalchinese"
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

// charsets are the labels of the WHATWG Encoding standard, the one browsers read,
// by encoding, followed on each line by the mail labels the standard leaves out.
// UTF-8, the "replacement" labels and x-user-defined are not listed: they take
// the UTF-8 fallback.
var charsets = func() map[string]encoding.Encoding {
	m := map[string]encoding.Encoding{}
	for _, c := range []struct {
		enc    encoding.Encoding
		labels string
	}{
		{charmap.CodePage866, "866 cp866 csibm866 ibm866"},
		{charmap.ISO8859_2, "csisolatin2 iso-8859-2 iso-ir-101 iso8859-2 iso88592 iso_8859-2 iso_8859-2:1987 l2 latin2 latin-2"},
		{charmap.ISO8859_3, "csisolatin3 iso-8859-3 iso-ir-109 iso8859-3 iso88593 iso_8859-3 iso_8859-3:1988 l3 latin3"},
		{charmap.ISO8859_4, "csisolatin4 iso-8859-4 iso-ir-110 iso8859-4 iso88594 iso_8859-4 iso_8859-4:1988 l4 latin4"},
		{charmap.ISO8859_5, "csisolatincyrillic cyrillic iso-8859-5 iso-ir-144 iso8859-5 iso88595 iso_8859-5 iso_8859-5:1988"},
		{charmap.ISO8859_6, "arabic asmo-708 csiso88596e csiso88596i csisolatinarabic ecma-114 iso-8859-6 iso-8859-6-e iso-8859-6-i iso-ir-127 iso8859-6 iso88596 iso_8859-6 iso_8859-6:1987"},
		{charmap.ISO8859_7, "csisolatingreek ecma-118 elot_928 greek greek8 iso-8859-7 iso-ir-126 iso8859-7 iso88597 iso_8859-7 iso_8859-7:1987 sun_eu_greek"},
		{charmap.ISO8859_8, "csiso88598e csisolatinhebrew hebrew iso-8859-8 iso-8859-8-e iso-ir-138 iso8859-8 iso88598 iso_8859-8 iso_8859-8:1988 visual"},
		{charmap.ISO8859_8I, "csiso88598i iso-8859-8-i logical"},
		{charmap.ISO8859_10, "csisolatin6 iso-8859-10 iso-ir-157 iso8859-10 iso885910 l6 latin6"},
		{charmap.ISO8859_13, "iso-8859-13 iso8859-13 iso885913 latin7"},
		{charmap.ISO8859_14, "iso-8859-14 iso8859-14 iso885914"},
		{charmap.ISO8859_15, "csisolatin9 iso-8859-15 iso8859-15 iso885915 iso_8859-15 l9 latin9 latin-9"},
		{charmap.ISO8859_16, "iso-8859-16 iso8859-16 latin10"},
		{charmap.KOI8R, "cskoi8r koi koi8 koi8-r koi8_r koi8r"},
		{charmap.KOI8U, "koi8-ru koi8-u koi8u"},
		{charmap.Macintosh, "csmacintosh mac macintosh x-mac-roman"},
		{charmap.Windows874, "dos-874 iso-8859-11 iso8859-11 iso885911 tis-620 windows-874"},
		{charmap.Windows1250, "cp1250 windows-1250 x-cp1250"},
		{charmap.Windows1251, "cp1251 windows-1251 x-cp1251"},
		{charmap.Windows1252, "ansi_x3.4-1968 ascii cp1252 cp819 csisolatin1 ibm819 iso-8859-1 iso-ir-100 iso8859-1 iso88591 iso_8859-1 iso_8859-1:1987 l1 latin1 us-ascii windows-1252 x-cp1252 latin-1"},
		{charmap.Windows1253, "cp1253 windows-1253 x-cp1253"},
		{charmap.Windows1254, "cp1254 csisolatin5 iso-8859-9 iso-ir-148 iso8859-9 iso88599 iso_8859-9 iso_8859-9:1989 l5 latin5 windows-1254 x-cp1254"},
		{charmap.Windows1255, "cp1255 windows-1255 x-cp1255"},
		{charmap.Windows1256, "cp1256 windows-1256 x-cp1256"},
		{charmap.Windows1257, "cp1257 windows-1257 x-cp1257"},
		{charmap.Windows1258, "cp1258 windows-1258 x-cp1258"},
		{charmap.MacintoshCyrillic, "x-mac-cyrillic x-mac-ukrainian"},
		{simplifiedchinese.GBK, "chinese csgb2312 csiso58gb231280 gb2312 gb_2312 gb_2312-80 gbk iso-ir-58 x-gbk cp936"},
		{simplifiedchinese.GB18030, "gb18030"},
		{traditionalchinese.Big5, "big5 big5-hkscs cn-big5 csbig5 x-x-big5 cp950"},
		{japanese.EUCJP, "cseucpkdfmtjapanese euc-jp x-euc-jp"},
		{japanese.ISO2022JP, "csiso2022jp iso-2022-jp"},
		{japanese.ShiftJIS, "csshiftjis ms932 ms_kanji shift-jis shift_jis sjis windows-31j x-sjis cp932"},
		{korean.EUCKR, "cseuckr csksc56011987 euc-kr iso-ir-149 korean ks_c_5601-1987 ks_c_5601-1989 ksc5601 ksc_5601 windows-949 cp949"},
		{unicode.UTF16(unicode.BigEndian, unicode.IgnoreBOM), "unicodefffe utf-16be"},
		{unicode.UTF16(unicode.LittleEndian, unicode.IgnoreBOM), "csunicode iso-10646-ucs-2 ucs-2 unicode unicodefeff utf-16 utf-16le"},
	} {
		for l := range strings.FieldsSeq(c.labels) {
			m[l] = c.enc
		}
	}
	return m
}()

// toUTF8 decodes text in its charset as browsers do (WHATWG Encoding): the
// single-byte charsets, and Japanese, Chinese and Korean (Shift_JIS, EUC-JP,
// ISO-2022-JP, GBK, GB18030, Big5, EUC-KR). ISO-8859-1 and US-ASCII read as
// windows-1252, except that UTF-8 labelled US-ASCII stays UTF-8. Anything else
// is taken as UTF-8 with invalid sequences replaced, so the result is always
// valid UTF-8.
func toUTF8(charset string, b []byte) string {
	label := strings.ToLower(strings.Trim(charset, `" `))
	ascii := label == "us-ascii" || label == "ascii" || label == "ansi_x3.4-1968"
	if enc, ok := charsets[label]; ok && !(ascii && utf8.Valid(b)) {
		if out, err := enc.NewDecoder().Bytes(b); err == nil {
			b = out
		}
	}
	if utf8.Valid(b) {
		return string(b)
	}
	return string(bytes.ToValidUTF8(b, []byte("�")))
}
