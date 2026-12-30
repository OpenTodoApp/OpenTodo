// Command sampleseed creates the sample account (OpenSpec change
// one-sample-account) in an empty data directory: Alex Demo, the owner, and
// Sam Rivera, the member of the shared project, with the same data as a public
// demo sandbox but as ordinary accounts with a password and every feature on.
// `make preview` runs it before it starts the server. It writes the ids of the
// named entities as JSON. It is a development tool and never part of the server.
//
//	go run ./cmd/sampleseed -data /tmp/preview [-summary out.json] [-now 2026-12-30T08:40:00Z]
package main

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"os"
	"path/filepath"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/auth"
	"github.com/OpenTodoApp/opentodo/internal/demo"
	"github.com/OpenTodoApp/opentodo/internal/store"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// The sign-ins of the sample account.
const (
	Email       = "alex@example.com"
	MemberEmail = "sam@example.com"
	Password    = "correct horse battery staple"
)

type summary struct {
	Email       string `json:"email"`
	MemberEmail string `json:"memberEmail"`
	// Phrase is the fixed, public sign-in of both sample people.
	Phrase string            `json:"phrase"`
	Owner  string            `json:"owner"`
	Member string            `json:"member"`
	IDs    map[string]string `json:"ids"`
}

func main() {
	data := flag.String("data", "", "empty data directory to create the account in (required)")
	out := flag.String("summary", "", "where to write the ids as JSON (default <data>/sample.json)")
	at := flag.String("now", "", "date the data from this RFC 3339 moment instead of the clock (not in the future: the server clamps later ops)")
	flag.Parse()
	if *data == "" {
		flag.Usage()
		os.Exit(2)
	}
	if err := os.MkdirAll(*data, 0o700); err != nil {
		fail(err)
	}
	now := time.Now()
	if *at != "" {
		t, err := time.Parse(time.RFC3339, *at)
		if err != nil {
			fail(err)
		}
		if t.After(now) {
			fail(errors.New("-now is in the future"))
		}
		now = t
	}
	s, err := run(context.Background(), *data, now)
	if err != nil {
		fail(err)
	}
	if *out == "" {
		*out = filepath.Join(*data, "sample.json")
	}
	b, _ := json.MarshalIndent(s, "", "  ")
	if err := os.WriteFile(*out, append(b, '\n'), 0o600); err != nil {
		fail(err)
	}
	fmt.Fprintf(os.Stderr, "sampleseed: %s and %s, ids in %s\n", Email, MemberEmail, *out)
}

func run(ctx context.Context, dataDir string, now time.Time) (summary, error) {
	db, err := store.Open(dataDir)
	if err != nil {
		return summary{}, err
	}
	defer db.Close()
	a := auth.NewService(db, time.Hour, false)
	if n, err := a.UserCount(ctx); err != nil || n > 0 {
		return summary{}, errors.Join(err, errors.New("the data directory already has accounts"))
	}
	owner, err := a.Register(ctx, Email, demo.Name, Password, "")
	if err != nil {
		return summary{}, fmt.Errorf("owner: %w", err)
	}
	_, secret, err := a.CreateInvitation(ctx, owner, MemberEmail, 0)
	if err != nil {
		return summary{}, fmt.Errorf("invitation: %w", err)
	}
	member, err := a.Register(ctx, MemberEmail, demo.CollaboratorName, Password, secret)
	if err != nil {
		return summary{}, fmt.Errorf("member: %w", err)
	}
	svc := opsync.NewService(db)
	// A seeded history is not a person posting: no comment rate limit.
	svc.SetCommentRateLimit(0, 0)
	// The preview shows every screen, as the demo does: every feature on.
	on := true
	all := map[string]*bool{}
	for _, f := range opsync.WorkspaceFeatures {
		all[f] = &on
	}
	for _, id := range []string{owner.ID, member.ID} {
		if _, err := svc.UpdateWorkspace(ctx, id, store.DefaultWorkspaceID(id), opsync.WorkspaceInput{Features: all}); err != nil {
			return summary{}, fmt.Errorf("features: %w", err)
		}
	}
	ids, err := demo.SeedAccount(ctx, svc, owner.ID, member.ID, now)
	if err != nil {
		return summary{}, err
	}
	return summary{Email: Email, MemberEmail: MemberEmail, Phrase: Password, Owner: owner.ID, Member: member.ID, IDs: ids}, nil
}

func fail(err error) {
	fmt.Fprintln(os.Stderr, "sampleseed:", err)
	os.Exit(1)
}
