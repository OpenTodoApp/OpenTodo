package cli

import (
	"bytes"
	"fmt"
	"os"
	"strings"
	"testing"
	"time"

	"golang.org/x/sys/unix"
)

// openPTY opens a pseudo-terminal pair, or skips the test where there is none.
func openPTY(t *testing.T) (master, tty *os.File) {
	t.Helper()
	master, err := os.OpenFile("/dev/ptmx", os.O_RDWR|unix.O_NOCTTY, 0)
	if err != nil {
		t.Skipf("no pseudo-terminal: %v", err)
	}
	t.Cleanup(func() { master.Close() })
	// SyscallConn, not Fd: Fd would make master blocking and ignore read deadlines.
	raw, err := master.SyscallConn()
	if err != nil {
		t.Fatal(err)
	}
	var n int
	if err := raw.Control(func(fd uintptr) {
		if err = unix.IoctlSetPointerInt(int(fd), unix.TIOCSPTLCK, 0); err == nil {
			n, err = unix.IoctlGetInt(int(fd), unix.TIOCGPTN)
		}
	}); err != nil || n < 0 {
		t.Fatal(err)
	}
	if err != nil {
		t.Skipf("unlock pseudo-terminal: %v", err)
	}
	tty, err = os.OpenFile(fmt.Sprintf("/dev/pts/%d", n), os.O_RDWR|unix.O_NOCTTY, 0)
	if err != nil {
		t.Skipf("open pseudo-terminal: %v", err)
	}
	t.Cleanup(func() { tty.Close() })
	return master, tty
}

// TestPasswordPromptOnATerminal types at a real terminal: nothing is echoed,
// Ctrl-D with nothing typed fails, and the terminal mode is restored.
func TestPasswordPromptOnATerminal(t *testing.T) {
	for _, c := range []struct{ typed, want, err string }{
		{"hunter2\r", "hunter2", ""},
		{"\x04", "", "EOF"},
		{"abc\x04\x04", "abc", ""},
	} {
		master, tty := openPTY(t)
		before, err := unix.IoctlGetTermios(int(tty.Fd()), unix.TCGETS)
		if err != nil {
			t.Fatal(err)
		}
		var stderr bytes.Buffer
		a := &App{Stdin: tty, Stderr: &stderr}
		a.init()
		type result struct {
			s   string
			err error
		}
		done := make(chan result, 1)
		go func() {
			s, err := a.defaultReadPassword("Password: ")
			done <- result{s, err}
		}()
		// Wait for raw mode, so the line is not echoed by the terminal itself.
		for deadline := time.Now().Add(5 * time.Second); ; {
			now, err := unix.IoctlGetTermios(int(tty.Fd()), unix.TCGETS)
			if err == nil && now.Lflag&unix.ECHO == 0 {
				break
			}
			if time.Now().After(deadline) {
				t.Fatal("echo never turned off")
			}
			time.Sleep(10 * time.Millisecond)
		}
		if _, err := master.WriteString(c.typed); err != nil {
			t.Fatal(err)
		}
		var r result
		select {
		case r = <-done:
		case <-time.After(5 * time.Second):
			t.Fatalf("%q: the prompt did not return", c.typed)
		}
		if r.s != c.want || (r.err == nil) != (c.err == "") || r.err != nil && r.err.Error() != c.err {
			t.Errorf("%q: got %q, %v; want %q, %s", c.typed, r.s, r.err, c.want, c.err)
		}
		after, err := unix.IoctlGetTermios(int(tty.Fd()), unix.TCGETS)
		if err != nil {
			t.Fatal(err)
		}
		if *after != *before {
			t.Errorf("%q: terminal mode not restored", c.typed)
		}
		_ = master.SetReadDeadline(time.Now().Add(200 * time.Millisecond))
		echoed := make([]byte, 256)
		n, _ := master.Read(echoed)
		if c.want != "" && strings.Contains(string(echoed[:n]), c.want) {
			t.Errorf("%q: echoed %q", c.typed, echoed[:n])
		}
	}
}
