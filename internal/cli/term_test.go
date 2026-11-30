package cli

import (
	"errors"
	"io"
	"strings"
	"testing"
	"testing/iotest"
)

func TestReadHidden(t *testing.T) {
	for _, c := range []struct {
		in, want string
		err      error
	}{
		{"hunter2\r", "hunter2", nil},
		{"hunter2\n", "hunter2", nil},
		{"\r", "", nil},
		{"hunt\x7f\x7fter2\r", "huter2", nil},
		{"pässe\x7f\x7f\x08\r", "pä", nil},
		{"wrong\x15right\r", "right", nil},
		// Ctrl-D with nothing typed fails like an end of input (ot exits 2,
		// "reading password: EOF"); after some characters it sends them and a
		// second Ctrl-D ends the line, as a terminal's line discipline does.
		{"\x04", "", io.EOF},
		{"", "", io.EOF},
		{"abc\x04\x04", "abc", nil},
		{"abc\x04def\r", "abcdef", nil},
		{"abc\x04\x7f\x04", "abc", nil},
		{"abc", "abc", nil},
		{"\x1a", "", io.EOF},
		{"abc\x03", "", errInterrupt},
	} {
		got, err := readHidden(iotest.OneByteReader(strings.NewReader(c.in)))
		if got != c.want || !errors.Is(err, c.err) {
			t.Errorf("readHidden(%q) = %q, %v; want %q, %v", c.in, got, err, c.want, c.err)
		}
	}
}

// zeroReader is a terminal at its end: reads return nothing and no error.
type zeroReader struct{}

func (zeroReader) Read([]byte) (int, error) { return 0, nil }

func TestReadHiddenStopsOnEmptyRead(t *testing.T) {
	if _, err := readHidden(zeroReader{}); err != io.EOF {
		t.Fatalf("err = %v, want io.EOF", err)
	}
}
