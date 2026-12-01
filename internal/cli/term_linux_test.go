package cli

import (
	"bytes"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"strings"
	"syscall"
	"testing"
	"time"
	"unsafe"
)

// openPTY opens a pseudo-terminal pair, or skips the test where there is none.
func openPTY(t *testing.T) (master, tty *os.File) {
	t.Helper()
	master, err := os.OpenFile("/dev/ptmx", os.O_RDWR|syscall.O_NOCTTY, 0)
	if err != nil {
		t.Skipf("no pseudo-terminal: %v", err)
	}
	t.Cleanup(func() { master.Close() })
	// SyscallConn, not Fd: Fd would make master blocking and ignore read deadlines.
	raw, err := master.SyscallConn()
	if err != nil {
		t.Fatal(err)
	}
	var unlock, n int32
	var errno syscall.Errno
	if err := raw.Control(func(fd uintptr) {
		if _, _, errno = syscall.Syscall(syscall.SYS_IOCTL, fd, syscall.TIOCSPTLCK, uintptr(unsafe.Pointer(&unlock))); errno == 0 {
			_, _, errno = syscall.Syscall(syscall.SYS_IOCTL, fd, syscall.TIOCGPTN, uintptr(unsafe.Pointer(&n)))
		}
	}); err != nil {
		t.Fatal(err)
	}
	if errno != 0 {
		t.Skipf("pseudo-terminal: %v", errno)
	}
	tty, err = os.OpenFile(fmt.Sprintf("/dev/pts/%d", n), os.O_RDWR|syscall.O_NOCTTY, 0)
	if err != nil {
		t.Skipf("open pseudo-terminal: %v", err)
	}
	t.Cleanup(func() { tty.Close() })
	return master, tty
}

// TestPasswordPromptHelper is the ot process of TestPasswordPromptOnATerminal:
// it reads the password from its terminal and prints what it got on stdout.
func TestPasswordPromptHelper(t *testing.T) {
	if os.Getenv("OT_PASSWORD_PROMPT_HELPER") != "1" {
		t.Skip("run by TestPasswordPromptOnATerminal")
	}
	a := &App{Stdin: os.Stdin, Stdout: os.Stdout, Stderr: os.Stderr}
	a.init()
	s, err := a.defaultReadPassword("Password: ")
	fmt.Printf("%q %v\n", s, err)
	os.Exit(0)
}

// TestPasswordPromptOnATerminal types at a real terminal, the prompt running in
// its own process with the terminal as its controlling terminal: nothing is
// echoed, Ctrl-D with nothing typed is an end of input, Ctrl-D after some
// characters sends them, Ctrl-C exits 130, and the terminal mode is restored.
func TestPasswordPromptOnATerminal(t *testing.T) {
	for _, c := range []struct {
		typed string
		code  int
		out   string
	}{
		{"hunter2\r", 0, `"hunter2" <nil>`},
		{"\x04", 0, `"" EOF`},
		{"abc\x04\x04", 0, `"abc" <nil>`},
		{"hunter\x03", 130, ""},
	} {
		master, tty := openPTY(t)
		before, ok := termios(tty.Fd())
		if !ok {
			t.Fatal("not a terminal")
		}
		cmd := exec.Command(os.Args[0], "-test.run=^TestPasswordPromptHelper$")
		cmd.Env = append(os.Environ(), "OT_PASSWORD_PROMPT_HELPER=1")
		var out bytes.Buffer
		cmd.Stdin, cmd.Stdout, cmd.Stderr = tty, &out, tty
		cmd.SysProcAttr = &syscall.SysProcAttr{Setsid: true, Setctty: true, Ctty: 0}
		if err := cmd.Start(); err != nil {
			// Some sandboxes refuse a new session with a controlling terminal.
			t.Skipf("start the prompt on its own terminal: %v", err)
		}
		done := make(chan error, 1)
		go func() { done <- cmd.Wait() }()
		for deadline := time.Now().Add(30 * time.Second); ; {
			if now, ok := termios(tty.Fd()); ok && now.Lflag&syscall.ECHO == 0 {
				break
			}
			if time.Now().After(deadline) {
				_ = cmd.Process.Kill()
				t.Fatalf("%q: echo never turned off", c.typed)
			}
			time.Sleep(10 * time.Millisecond)
		}
		if _, err := master.WriteString(c.typed); err != nil {
			t.Fatal(err)
		}
		var err error
		select {
		case err = <-done:
		case <-time.After(30 * time.Second):
			_ = cmd.Process.Kill()
			t.Fatalf("%q: the prompt did not return", c.typed)
		}
		code := 0
		if exit := (*exec.ExitError)(nil); errors.As(err, &exit) {
			code = exit.ExitCode()
		} else if err != nil {
			t.Fatal(err)
		}
		if got := strings.TrimSpace(strings.SplitN(out.String(), "\n", 2)[0]); code != c.code || got != c.out {
			t.Errorf("%q: exit %d, %q; want exit %d, %q", c.typed, code, got, c.code, c.out)
		}
		if after, _ := termios(tty.Fd()); after != before {
			t.Errorf("%q: terminal mode not restored", c.typed)
		}
		_ = master.SetReadDeadline(time.Now().Add(500 * time.Millisecond))
		var shown []byte
		buf := make([]byte, 256)
		for {
			n, err := master.Read(buf)
			shown = append(shown, buf[:n]...)
			if err != nil {
				break
			}
		}
		if !strings.HasPrefix(string(shown), "Password: \r\n") || strings.Contains(string(shown), "hunt") || strings.Contains(string(shown), "abc") {
			t.Errorf("%q: the terminal showed %q", c.typed, shown)
		}
	}
}
