package importer

import (
	"context"
	"strings"
	"testing"
)

// Notes from other apps (OpenSpec change notes-import): Markdown folders and
// files, Evernote exports; tags become labels, wiki links point at the notes,
// a second import skips them and undo removes them.

const vault = `---
title: Kitchen plan
tags: [home, "renovation"]
created: 2026-11-02
---
Oak or stone? See [[Suppliers|the list]] and [[Missing note]].

#idea #12 ![[photo.png]]
`

func TestMarkdownVaultImport(t *testing.T) {
	h := newHarness(t)
	ctx := context.Background()
	data := string(zipOf(t, map[string]string{
		"Vault/Kitchen.md":              vault,
		"Vault/Shops/Suppliers.md":      "# Suppliers\n\n- Oak & Co\n- Stone Ltd #home\n",
		"Vault/Bear.textbundle/text.md": "Just text\n",
		"Vault/photo.png":               "png",
		"Vault/.obsidian/app.json":      "{}",
	}))
	plan, err := h.svc.Preview(ctx, h.uid, []byte(data), Options{})
	if err != nil {
		t.Fatal(err)
	}
	if plan.Format != markdownFormat || plan.Totals.Notes != 3 || plan.Totals.NewLabels != 3 {
		t.Fatalf("plan = %+v %+v", plan.Format, plan.Totals)
	}
	if len(plan.Notes) != 1 || !strings.HasPrefix(plan.Notes[0], "1 other file ") {
		t.Fatalf("notes = %q", plan.Notes)
	}
	job := h.run(data, Options{})
	if job.Status != StatusDone {
		t.Fatalf("job = %+v", job)
	}
	notes := map[string]map[string]string{}
	for _, e := range h.list("note", true) {
		notes[e.String("title")] = map[string]string{"id": e.String("id"), "description": e.String("description"), "labels": string(e["labels"]), "created": string(e["created_at"])}
	}
	k, s := notes["Kitchen plan"], notes["Suppliers"]
	if k == nil || s == nil || notes["Bear"] == nil {
		t.Fatalf("notes = %v", notes)
	}
	if want := "Oak or stone? See [the list](?note=" + s["id"] + ") and Missing note.\n\n#idea #12 ![[photo.png]]"; k["description"] != want {
		t.Fatalf("kitchen text = %q, want %q", k["description"], want)
	}
	if strings.Count(k["labels"], ",") != 2 || k["created"] == "" {
		t.Fatalf("kitchen = %v", k)
	}
	if s["description"] != "- Oak & Co\n- Stone Ltd #home" {
		t.Fatalf("suppliers = %q", s["description"])
	}
	again, err := h.svc.Preview(ctx, h.uid, []byte(data), Options{})
	if err != nil || again.Totals.Create != 0 || again.Totals.Skip != 3 {
		t.Fatalf("second preview = %+v, %v", again.Totals, err)
	}
	if _, err := h.svc.Undo(ctx, h.uid, job.ID); err != nil {
		t.Fatal(err)
	}
	for _, e := range h.list("note", true) {
		if !e.Deleted() {
			t.Fatalf("undo left %v", e)
		}
	}
}

func TestOneMarkdownFile(t *testing.T) {
	opts := Options{}
	opts.SetFileName("Groceries.md")
	parsed, err := Parse([]byte("- milk\n- bread\n"), opts)
	if err != nil || parsed.Format != markdownFormat || len(parsed.Rows) != 1 || parsed.Rows[0].Title != "Groceries" {
		t.Fatalf("parsed = %+v, %v", parsed, err)
	}
}

const enex = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE en-export SYSTEM "http://xml.evernote.com/pub/evernote-export4.dtd">
<en-export export-date="20261201T100000Z" application="Evernote">
<note><title>Trip &amp; packing</title><created>20261105T083000Z</created><tag>travel</tag><tag>Travel</tag>
<note-attributes><source-url>https://example.org/trip</source-url></note-attributes>
<content><![CDATA[<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE en-note SYSTEM "http://xml.evernote.com/pub/enml2.dtd">
<en-note><h2>Before</h2><div><en-todo checked="true"/>Passport</div><div><en-todo/>Charger</div><div>Book <b>early</b>, see <a href="https://example.org/x">this</a>.</div>
<ul><li>one<ul><li>two</li></ul></li></ul><div><br/></div><en-media type="image/png" hash="00"/><en-crypt>xx</en-crypt></en-note>]]></content>
<resource><mime>image/png</mime></resource></note>
</en-export>`

func TestEvernoteExport(t *testing.T) {
	parsed, err := Parse([]byte(enex), Options{})
	if err != nil {
		t.Fatal(err)
	}
	if parsed.Format != enexFormat || len(parsed.Rows) != 1 {
		t.Fatalf("parsed = %+v", parsed)
	}
	r := parsed.Rows[0]
	want := "## Before\n\n- [x] Passport\n\n- [ ] Charger\n\nBook **early**, see [this](https://example.org/x).\n\n- one\n  - two\n\n[example.org](https://example.org/trip)"
	if r.Title != "Trip & packing" || r.Description != want || len(r.Labels) != 1 || r.CreatedAt == 0 || len(r.Warnings) != 1 {
		t.Fatalf("row = %+v\ntext = %q", r, r.Description)
	}
	if len(parsed.Notes) != 1 || !strings.HasPrefix(parsed.Notes[0], "1 attached file ") {
		t.Fatalf("notes = %q", parsed.Notes)
	}
}
