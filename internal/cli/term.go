package cli

import (
	"fmt"
	"os"
	"os/signal"

	"golang.org/x/term"
)

// isTerminal reports whether f is a terminal (a console on Windows).
func isTerminal(f *os.File) bool { return term.IsTerminal(int(f.Fd())) }

// readTerminalPassword reads a line from the terminal f without echo. Ctrl-C
// restores the terminal before the process exits, so the shell gets its echo back.
func readTerminalPassword(f *os.File) (string, error) {
	fd := int(f.Fd())
	state, err := term.GetState(fd)
	if err != nil {
		return "", err
	}
	interrupt := make(chan os.Signal, 1)
	signal.Notify(interrupt, os.Interrupt)
	done := make(chan struct{})
	defer func() { signal.Stop(interrupt); close(done) }()
	go func() {
		select {
		case <-interrupt:
			_ = term.Restore(fd, state)
			fmt.Fprintln(os.Stderr)
			os.Exit(130)
		case <-done:
		}
	}()
	b, err := term.ReadPassword(fd)
	return string(b), err
}
