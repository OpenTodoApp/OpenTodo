package importer

import (
	"fmt"
	"strings"
	"testing"
	"time"
)

// ofXML wraps records in an OmniFocus v2 contents.xml.
func ofXML(records string) string {
	return `<?xml version="1.0" encoding="utf-8" standalone="no"?>` + "\n" +
		`<omnifocus xmlns="http://www.omnigroup.com/namespace/OmniFocus/v2" app-id="com.omnigroup.OmniFocus3">` + records + `</omnifocus>`
}

func rowByTitle(t *testing.T, p *Parsed, title string) (int, Row) {
	t.Helper()
	for i, r := range p.Rows {
		if r.Title == title {
			return i, r
		}
	}
	t.Fatalf("no row %q in %+v", title, p.Rows)
	return 0, Row{}
}

const ofMaster = `
<context id="ctxErrands"><name>Errands</name><rank>0</rank></context>
<context id="ctxPhone"><name>Phone</name><rank>1</rank></context>
<folder id="fWork"><name>Work</name><rank>0</rank></folder>
<task id="pLaunch"><project><folder idref="fWork"/><status>active</status></project><name>Launch</name><rank>0</rank></task>
<task id="tShip"><task idref="pLaunch"/><name>Ship</name><rank>30</rank></task>
<task id="tCopy"><task idref="pLaunch"/><name>Write copy</name><rank>10</rank><context idref="ctxErrands"/></task>
<task id="tReview"><task idref="pLaunch"/><name>Review</name><rank>20</rank></task>
<task id="tLegal"><task idref="tReview"/><name>Ask legal</name><rank>0</rank></task>
<task-to-tag id="tt1"><task idref="tCopy"/><context idref="ctxPhone"/><rank-in-task>1</rank-in-task></task-to-tag>
<task id="tBins"><task idref="pLaunch"/><name>Bins</name><rank>40</rank><due>2026-01-06T19:00:00.000Z</due><repetition-rule>FREQ=WEEKLY;INTERVAL=2</repetition-rule><repetition-method>fixed</repetition-method></task>
<task id="tPlants"><task idref="pLaunch"/><name>Plants</name><rank>50</rank><due>2026-01-06T00:00:00.000</due><repetition-rule>FREQ=DAILY</repetition-rule><repetition-method>start-after-completion</repetition-method></task>
<task id="tDraft"><inbox>true</inbox><name>Draft</name><rank>0</rank></task>
<task id="tGone"><inbox>true</inbox><name>Gone</name><rank>1</rank></task>
`

func TestOmniFocusBackupMapping(t *testing.T) {
	data := ofPackageWithMarker(t)
	p, err := parseWith(t, data, inRome)
	if err != nil {
		t.Fatal(err)
	}
	if p.Format != omnifocusBackupFormat {
		t.Fatalf("format = %s", p.Format)
	}
	_, work := rowByTitle(t, p, "Work")
	_, launch := rowByTitle(t, p, "Launch")
	if work.Kind != KindProject || launch.Kind != KindProject || launch.ParentSourceID != work.SourceID {
		t.Fatalf("folder and project = %+v %+v", work, launch)
	}
	var order []string
	for _, r := range p.Rows {
		if r.ProjectSourceID == launch.SourceID {
			order = append(order, r.Title)
		}
	}
	if got := strings.Join(order, "|"); got != "Write copy|Review|Ask legal|Ship|Bins|Plants" {
		t.Fatalf("order = %s", got)
	}
	_, legal := rowByTitle(t, p, "Ask legal")
	_, review := rowByTitle(t, p, "Review")
	if legal.ParentSourceID != review.SourceID {
		t.Fatalf("subtask = %+v", legal)
	}
	_, cp := rowByTitle(t, p, "Write copy")
	if strings.Join(cp.Labels, "|") != "Errands|Phone" {
		t.Fatalf("labels = %v", cp.Labels)
	}
	_, bins := rowByTitle(t, p, "Bins")
	if bins.Recurrence != "every 2 weeks" || bins.Due == nil || bins.Due.Date != "2026-01-06" || bins.Due.Time != "20:00" {
		t.Fatalf("bins = %+v %+v", bins, bins.Due)
	}
	_, plants := rowByTitle(t, p, "Plants")
	if plants.Recurrence != "every day after completion" || plants.Due == nil || plants.Due.Date != "2026-01-06" || plants.Due.Time != "" {
		t.Fatalf("plants = %+v %+v", plants, plants.Due)
	}
	rowByTitle(t, p, "Final draft")
	for _, r := range p.Rows {
		if r.Title == "Gone" || r.Title == "Draft" || r.Title == "Ignored reference" {
			t.Fatalf("stale row %+v", r)
		}
	}
}

// ofPackageWithMarker is a compressed .ofocus-backup folder: the master, a
// later transaction, an empty merge marker and a client file.
func ofPackageWithMarker(t *testing.T) []byte {
	t.Helper()
	files := map[string]string{
		"Backup.ofocus-backup/20260106090000=bbb+aaa.zip": string(zipOf(t, map[string]string{"contents.xml": ofXML(
			`<task id="tDraft" op="update"><inbox>true</inbox><name>Final draft</name><rank>0</rank></task><task id="tGone" op="delete"/>` +
				`<task id="pLaunch" op="reference"><project/><name>Ignored reference</name></task>`)})),
		"Backup.ofocus-backup/00000000000000=aaa+bbb.zip":     string(zipOf(t, map[string]string{"contents.xml": ofXML(ofMaster)})),
		"Backup.ofocus-backup/20260105090000=ccc+aaa+bbb.zip": string(zipOf(t, nil)),
		"Backup.ofocus-backup/20260106090000=bbb.client":      "<plist/>",
	}
	return zipOf(t, files)
}

func TestOmniFocusBackupBareContents(t *testing.T) {
	p, err := parseWith(t, []byte(ofXML(ofMaster)), nil)
	if err != nil || p.Format != omnifocusBackupFormat {
		t.Fatalf("%v %v", p, err)
	}
	rowByTitle(t, p, "Gone")
}

func TestOmniFocusBackupUnexpressibleRepeat(t *testing.T) {
	x := ofXML(`<task id="a"><inbox>true</inbox><name>Odd</name><due>2026-01-30T00:00:00.000</due><repetition-rule>FREQ=SECONDLY</repetition-rule></task>`)
	p, err := parseWith(t, []byte(x), nil)
	if err != nil {
		t.Fatal(err)
	}
	if p.Rows[0].Recurrence != "" || !strings.Contains(strings.Join(p.Rows[0].Warnings, "|"), `repeat rule "FREQ=SECONDLY" cannot be expressed`) {
		t.Fatalf("row = %+v", p.Rows[0])
	}
}

// A newer backup of the same database keeps the OmniFocus ids, so a second
// import skips what the first created.
func TestOmniFocusBackupStableSourceIDs(t *testing.T) {
	a, err := parseWith(t, []byte(ofXML(ofMaster)), nil)
	if err != nil {
		t.Fatal(err)
	}
	b, err := parseWith(t, ofPackageWithMarker(t), nil)
	if err != nil {
		t.Fatal(err)
	}
	_, ra := rowByTitle(t, a, "Ship")
	_, rb := rowByTitle(t, b, "Ship")
	if ra.SourceID != "omnifocus:tShip" || ra.SourceID != rb.SourceID || rb.Origin == nil || rb.Origin.ID != "tShip" {
		t.Fatalf("source ids %q %q %+v", ra.SourceID, rb.SourceID, rb.Origin)
	}
}

// Choosing either OmniFocus format reads the other file as what it is (D7).
func TestOmniFocusSiblingFormats(t *testing.T) {
	p, err := parseWith(t, ofPackageWithMarker(t), func(o *Options) { o.Format = omnifocusFormat })
	if err != nil || p.Format != omnifocusBackupFormat {
		t.Fatalf("backup read as csv: %v %v", p, err)
	}
	p, err = parseWith(t, []byte(ofXML(ofMaster)), func(o *Options) { o.Format = omnifocusFormat })
	if err != nil || p.Format != omnifocusBackupFormat {
		t.Fatalf("contents.xml read as csv: %v %v", p, err)
	}
	csv := ofHeader2 + "1,Project,Home,active,,,,,,,0,\r\n"
	p, err = parseWith(t, []byte(csv), func(o *Options) { o.Format = omnifocusBackupFormat })
	if err != nil || p.Format != omnifocusFormat {
		t.Fatalf("csv read as backup: %v %v", p, err)
	}
	_, err = parseWith(t, ofPackageWithMarker(t), func(o *Options) { o.Format = "todoist-csv" })
	wantFileError(t, err, "does not match the archive (an OmniFocus backup)")
	if got := DetectedFormat(ofPackageWithMarker(t), 10<<20); got != omnifocusBackupFormat {
		t.Fatalf("detected = %q", got)
	}
}

func TestOmniFocusBackupLimits(t *testing.T) {
	t.Run("archive bomb", func(t *testing.T) {
		big := strings.Repeat(" ", 3<<20) // compresses to almost nothing
		inner := string(zipOf(t, map[string]string{"contents.xml": ofXML(big)}))
		data := zipOf(t, map[string]string{"B.ofocus-backup/00000000000000=a+b.zip": inner, "B.ofocus-backup/20260101000000=c+a.zip": inner})
		_, err := parseWith(t, data, func(o *Options) { o.maxBytes = 512 << 10 }) // 5 MB unpacked in all
		wantFileError(t, err, "too large when unpacked")
	})
	t.Run("doctype and entities", func(t *testing.T) {
		x := `<?xml version="1.0"?><!DOCTYPE omnifocus [<!ENTITY a "aaaaaaaaaa"><!ENTITY b "&a;&a;&a;&a;&a;&a;&a;&a;">]>` +
			`<omnifocus xmlns="http://www.omnigroup.com/namespace/OmniFocus/v2"><task id="x"><name>&b;</name></task></omnifocus>`
		_, err := parseWith(t, []byte(x), func(o *Options) { o.Format = omnifocusBackupFormat })
		wantFileError(t, err, "document type declaration")
	})
	t.Run("undeclared entity", func(t *testing.T) {
		_, err := parseWith(t, []byte(ofXML(`<task id="x"><name>&ext;</name></task>`)), nil)
		wantFileError(t, err, "not readable XML")
	})
	t.Run("depth", func(t *testing.T) {
		deep := strings.Repeat("<n>", 100) + strings.Repeat("</n>", 100)
		_, err := parseWith(t, []byte(ofXML(`<task id="x">`+deep+`</task>`)), nil)
		wantLimit(t, "depth", err, "nested more than 64")
	})
	t.Run("encrypted file", func(t *testing.T) {
		data := zipOf(t, map[string]string{"B.ofocus/encrypted": "<plist/>", "B.ofocus/00000000000000=a+b.zip": "\x00garbage"})
		_, err := parseWith(t, data, nil)
		wantFileError(t, err, "encrypted")
	})
	t.Run("encrypted transactions", func(t *testing.T) {
		data := zipOf(t, map[string]string{"B.ofocus/00000000000000=a+b.zip": "OmniFileEncryption\x00\x00garbage"})
		_, err := parseWith(t, data, nil)
		wantFileError(t, err, "encrypted")
	})
	t.Run("only contents.xml is unpacked", func(t *testing.T) {
		big := strings.Repeat("a", 8<<20) // an attachment far over the budget, and an unsafe name
		inner := string(zipOf(t, map[string]string{"../contents.xml": ofXML(""), "data/big.bin": big, "contents.xml": ofXML(`<task id="a"><inbox>true</inbox><name>A</name></task>`)}))
		p, err := parseWith(t, zipOf(t, map[string]string{"B.ofocus-backup/00000000000000=a+b.zip": inner}), func(o *Options) { o.maxBytes = 512 << 10 })
		if err != nil || len(p.Rows) != 1 {
			t.Fatalf("%v %v", p, err)
		}
	})
	t.Run("no transaction", func(t *testing.T) {
		_, err := parseWith(t, zipOf(t, map[string]string{"B.ofocus-backup/00000000000000=a+b.zip": string(zipOf(t, nil))}), nil)
		wantFileError(t, err, "no readable transaction")
	})
	t.Run("other root", func(t *testing.T) {
		_, err := parseWith(t, []byte(`<omnifocus xmlns="urn:other">x http://www.omnigroup.com/namespace/OmniFocus/v2</omnifocus>`), func(o *Options) { o.Format = omnifocusBackupFormat })
		wantFileError(t, err, "not an OmniFocus contents.xml")
	})
}

// Floating dates keep their wall clock; zoned ones move into the import's zone.
func TestOmniFocusBackupDates(t *testing.T) {
	x := ofXML(`<task id="a"><inbox>true</inbox><name>A</name><added>2026-01-02T09:00:00.000Z</added>` +
		`<due>2026-03-01T17:30:00.000</due><planned>2026-02-27T23:30:00.000Z</planned><start>2026-02-20T23:30:00.000Z</start></task>`)
	p, err := parseWith(t, []byte(x), inRome)
	if err != nil {
		t.Fatal(err)
	}
	r := p.Rows[0]
	if r.Due == nil || r.Due.Date != "2026-02-28" || r.Due.Time != "00:30" || r.Deadline != "2026-03-01" || r.Start != "2026-02-21" {
		t.Fatalf("row = %+v %+v", r, r.Due)
	}
	if r.CreatedAt != time.Date(2026, 1, 2, 9, 0, 0, 0, time.UTC).UnixMilli() {
		t.Fatalf("created = %d", r.CreatedAt)
	}
}

func inRome(o *Options) {
	o.TimeZone = "Europe/Rome"
	if err := o.Normalize(); err != nil {
		panic(err)
	}
}

// A folder cycle and a deep outline import without a parent loop or a deep
// call stack: parents come from the walk.
func TestOmniFocusBackupCyclesAndDepth(t *testing.T) {
	var b strings.Builder
	b.WriteString(`<folder id="fa"><folder idref="fb"/><name>A</name></folder><folder id="fb"><folder idref="fa"/><name>B</name></folder>`)
	b.WriteString(`<task id="t0"><inbox>true</inbox><name>T0</name></task>`)
	const depth = 20000
	for i := 1; i < depth; i++ {
		fmt.Fprintf(&b, `<task id="t%d"><task idref="t%d"/><name>T%d</name></task>`, i, i-1, i)
	}
	p, err := parseWith(t, []byte(ofXML(b.String())), nil)
	if err != nil {
		t.Fatal(err)
	}
	_, fa := rowByTitle(t, p, "A")
	_, fb := rowByTitle(t, p, "B")
	if fa.ParentSourceID != "" || fb.ParentSourceID != fa.SourceID {
		t.Fatalf("cycle: %+v %+v", fa, fb)
	}
	_, last := rowByTitle(t, p, fmt.Sprintf("T%d", depth-1))
	if last.ParentSourceID != fmt.Sprintf("omnifocus:t%d", depth-2) {
		t.Fatalf("deep = %+v", last)
	}
}
