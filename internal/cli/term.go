package cli

import (
	"errors"
	"fmt"
	"io"
	"os"
	"unicode/utf8"

	"golang.org/x/term"
)

// isTerminal reports whether f is a terminal (a console on Windows).
func isTerminal(f *os.File) bool { return term.IsTerminal(int(f.Fd())) }

var errInterrupt = errors.New("interrupted")

// readTerminalPassword reads a line from the terminal f without echo. The
// terminal is in raw mode meanwhile and restored afterwards; Ctrl-C restores it
// before ot exits, so the shell gets its echo back.
func (a *App) readTerminalPassword(f *os.File) (string, error) {
	fd := int(f.Fd())
	state, err := term.MakeRaw(fd)
	if err != nil {
		return "", err
	}
	defer func() { _ = term.Restore(fd, state) }()
	s, err := readHidden(f)
	if errors.Is(err, errInterrupt) {
		_ = term.Restore(fd, state)
		fmt.Fprintln(a.Stderr)
		os.Exit(130)
	}
	return s, err
}

// readHidden reads one line from a terminal in raw mode the way its line
// discipline would: Enter ends it, Backspace and Ctrl-U erase, Ctrl-D (Ctrl-Z
// on Windows) sends what is pending and ends the line when nothing is, an end
// of input with nothing typed is io.EOF, and Ctrl-C is errInterrupt.
func readHidden(r io.Reader) (string, error) {
	var line []byte
	pending := 0 // bytes typed since the last Ctrl-D, which Backspace may erase
	var b [1]byte
	for {
		n, err := r.Read(b[:])
		if n == 0 {
			if err == nil {
				err = io.EOF
			}
			if err != io.EOF || len(line) == 0 {
				return "", err
			}
			return string(line), nil
		}
		switch c := b[0]; c {
		case '\r', '\n':
			return string(line), nil
		case 0x03:
			return "", errInterrupt
		case 0x04, 0x1a:
			if pending == 0 {
				if len(line) == 0 {
					return "", io.EOF
				}
				return string(line), nil
			}
			pending = 0
		case 0x7f, '\b':
			if pending > 0 {
				_, size := utf8.DecodeLastRune(line)
				size = min(size, pending)
				line, pending = line[:len(line)-size], pending-size
			}
		case 0x15:
			line, pending = line[:len(line)-pending], 0
		default:
			line = append(line, c)
			pending++
		}
	}
}
