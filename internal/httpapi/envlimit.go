package httpapi

import (
	"os"
	"strconv"
	"strings"
)

// envPositiveInt is the positive integer in the named environment variable, or
// def when it is unset or not one.
func envPositiveInt(name string, def int) int {
	raw := strings.TrimSpace(os.Getenv(name))
	if raw == "" {
		return def
	}
	n, err := strconv.Atoi(raw)
	if err != nil || n < 1 {
		return def
	}
	return n
}
