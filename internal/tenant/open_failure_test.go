package tenant

import (
	"context"
	"net/http"
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/store"
)

// A tenant that fails to open returns the error instead of panicking, and
// releases the data directory so a maintenance command can take it.
func TestOpenFailureReleasesTheDataDirectory(t *testing.T) {
	dir := t.TempDir()
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	tn, err := Open(ctx, testConfig(dir), Options{Version: "test", Web: http.NotFoundHandler()})
	if err == nil {
		tn.Close()
		t.Fatal("Open with a cancelled context succeeded")
	}
	if tn != nil {
		t.Fatalf("Open returned a tenant with the error %v", err)
	}
	release, err := store.Lock(dir)
	if err != nil {
		t.Fatalf("the data directory is still held after a failed Open: %v", err)
	}
	release()
}
