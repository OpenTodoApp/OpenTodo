package httpapi

import "testing"

// Only one parsed, allow-listed media type is served inline, and the parsed
// type is what is sent: a stored list never reaches the browser.
func TestInlineTypeServesOneParsedType(t *testing.T) {
	for mt, want := range map[string]string{
		"video/mp4": "video/mp4", "VIDEO/MP4": "video/mp4", "audio/mpeg": "audio/mpeg", "image/png": "image/png",
		"text/plain; charset=utf-8": "text/plain; charset=utf-8", "application/pdf": "application/pdf",
		"video/x,text/html": "", "audio/mpeg,text/html": "", "text/html": "", "image/svg+xml": "", "video/": "", "": "",
	} {
		got, ok := inlineType(mt)
		if ok != (want != "") || got != want {
			t.Errorf("inlineType(%q) = %q %v, want %q", mt, got, ok, want)
		}
	}
}
