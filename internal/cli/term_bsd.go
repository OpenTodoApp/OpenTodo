//go:build darwin || freebsd || netbsd || openbsd || dragonfly

package cli

import "syscall"

const ioctlGetTermios, ioctlSetTermios = syscall.TIOCGETA, syscall.TIOCSETA
