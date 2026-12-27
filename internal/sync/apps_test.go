package sync

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"slices"
	"strings"
	"testing"
)

func TestAppsVectors(t *testing.T) {
	raw, err := os.ReadFile("../../web/src/lib/apps.vectors.json")
	if err != nil {
		t.Fatal(err)
	}
	var v struct {
		Clean []struct {
			URL   string
			Clean *string
		}
		Shown []struct {
			Value string
			Shown []string
		}
	}
	if err := json.Unmarshal(raw, &v); err != nil {
		t.Fatal(err)
	}
	for _, c := range v.Clean {
		got, ok := CleanAppURL(c.URL)
		if ok != (c.Clean != nil) || ok && got != *c.Clean {
			t.Errorf("CleanAppURL(%q) = %q, %v", c.URL, got, ok)
		}
	}
	for _, c := range v.Shown {
		got := []string{}
		for _, a := range ShownApps(ParseApps(c.Value)) {
			got = append(got, a.URL)
		}
		if !slices.Equal(got, c.Shown) {
			t.Errorf("shown of %s = %v, want %v", c.Value, got, c.Shown)
		}
	}
}

func TestAppsPut(t *testing.T) {
	put := func(list []App, app, url, by string) []App {
		t.Helper()
		out, err := PutApp(list, app, url, by)
		if err != nil {
			t.Fatal(err)
		}
		return out
	}
	is := func(got []App, want string) {
		t.Helper()
		if s := AppsString(got); s != want {
			t.Fatalf("got  %s\nwant %s", s, want)
		}
	}
	one := put(nil, "family", "https://f.example/", "t1")
	is(one, `[{"app":"family","url":"https://f.example","by":"t1"}]`)
	is(put(one, "family", "https://f.example", "t1"), AppsString(one))
	is(put(one, "family", "https://new.example", "t1"), `[{"app":"family","url":"https://new.example","by":"t1"}]`)
	is(put(one, "family", "https://f.example", "t2"), `[{"app":"family","url":"https://f.example","by":"t2"}]`)
	is(put(one, "family", "https://lake.example", "t2"), `[{"app":"family","url":"https://f.example","by":"t1"},{"app":"family","url":"https://lake.example","by":"t2"}]`)
	// Moving onto an address that is listed leaves one entry.
	two := put(one, "family", "https://lake.example", "t2")
	is(put(two, "family", "https://f.example", "t2"), `[{"app":"family","url":"https://f.example","by":"t2"}]`)

	// Removed stays removed, with a new token and at a new address.
	off := []App{{App: "family", URL: "https://f.example", By: "t1", Off: true}}
	is(put(off, "family", "https://f.example", "t2"), `[{"app":"family","url":"https://f.example","by":"t2","off":true}]`)
	is(put(off, "family", "https://new.example", "t1"), `[{"app":"family","url":"https://new.example","by":"t1","off":true}]`)

	if _, err := PutApp(nil, "Family", "https://f.example", "t"); !errors.Is(err, ErrAppInvalid) {
		t.Fatalf("a bad id: %v", err)
	}
	if _, err := PutApp(nil, "family", "https://f.example/"+strings.Repeat("a", 500), "t"); !errors.Is(err, ErrAppInvalid) {
		t.Fatalf("a long address: %v", err)
	}
	var full []App
	for i := range MaxApps {
		full = put(full, "read", fmt.Sprintf("https://r%d.example", i), fmt.Sprint("t", i))
	}
	if _, err := PutApp(full, "family", "https://f.example", "t"); !errors.Is(err, ErrAppsFull) {
		t.Fatalf("a full list: %v", err)
	}
	full[3].Off = true
	if got := put(full, "family", "https://f.example", "t"); len(got) != MaxApps || got[MaxApps-1].App != "family" {
		t.Fatalf("a removed entry did not make room: %v", got)
	}
}

func TestAppsDrop(t *testing.T) {
	list := []App{{App: "read", URL: "https://r.example", By: "t1"}, {App: "family", URL: "https://f.example", By: "t2", Off: true}, {App: "read", URL: "https://b.example"}}
	if got := DropApp(list, "t1"); len(got) != 2 {
		t.Fatalf("t1: %v", got)
	}
	if got := DropApp(list, "t2"); len(got) != 3 {
		t.Fatalf("a removed entry was dropped: %v", got)
	}
}
