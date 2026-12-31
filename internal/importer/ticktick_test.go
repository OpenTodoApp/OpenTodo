package importer

import (
	"fmt"
	"os"
	"slices"
	"strings"
	"testing"
)

func TestTickTickMultipleReminders(t *testing.T) {
	const header = "Date: 2026-01-01\nFolder Name,List Name,Title,Kind,Due Date,Is All Day,Reminder,taskId\n"
	for _, tc := range []struct {
		name, allDay, triggers  string
		first, second, warnings int
	}{
		{"newline", "false", "-PT30M\nPT0S", -30, 0, 0},
		{"comma", "false", "-PT30M,PT0S", -30, 0, 0},
		{"carriage return", "false", "-PT30M\rPT0S", -30, 0, 0},
		{"all day", "true", "-PT14H\r\nPT9H", -1380, 0, 0},
		{"mixed", "false", "-PT30M, invalid\n \n PT0S", -30, 0, 1},
	} {
		t.Run(tc.name, func(t *testing.T) {
			data := header + ",Inbox,Demo,TEXT,2030-01-02T10:00:00+0000," + tc.allDay + ",\"" + tc.triggers + "\",t1\n"
			p, err := parseWith(t, []byte(data), nil)
			if err != nil {
				t.Fatal(err)
			}
			if len(p.Rows) != 1 {
				t.Fatalf("got %d rows, want 1", len(p.Rows))
			}
			r := p.Rows[0]
			want := []Reminder{{Offset: tc.first}, {Offset: tc.second}}
			if !slices.Equal(r.Reminders, want) || len(r.Warnings) != tc.warnings {
				t.Fatalf("got reminders %+v and warnings %v, want %+v and %d warnings", r.Reminders, r.Warnings, want, tc.warnings)
			}
		})
	}
}

// Checklist tasks (OpenSpec change ticktick-checklists). The fixture is
// synthetic, after the backup described in discussion #1570.
func TestTickTickChecklists(t *testing.T) {
	data, err := os.ReadFile("testdata/ticktick-csv/checklists.csv")
	if err != nil {
		t.Fatal(err)
	}
	p, err := parseWith(t, data, nil)
	if err != nil {
		t.Fatal(err)
	}
	const done = 1791913500000 // 2026-10-13T17:45:00Z
	var got []string
	for _, r := range p.Rows {
		if r.Kind == KindTask {
			got = append(got, fmt.Sprintf("%s|%s|%q|%v|%d", strings.TrimPrefix(r.SourceID, "ticktick:"), r.Title, r.Description, r.Completed, r.CompletedAt))
		}
	}
	closed := fmt.Sprintf(`|""|true|%d`, done)
	want := []string{
		"t200001|Completed with items on one line" + closed,
		"t200001:item:1|Item 1" + closed,
		"t200001:item:2|Item 2" + closed,
		"t200001:item:3|Item 3" + closed,
		"t200001:item:4|Item 4" + closed,
		fmt.Sprintf(`t200002|Completed with a description|"Line 1\nLine 2\n\nLine 3"|true|%d`, done),
		"t200002:item:1|Item 1" + closed,
		"t200002:item:2|Item 2" + closed,
		"t200002:item:3|Item 3" + closed,
		"t200002:item:4|Item 4" + closed,
		`t200003|Open with a description|"Line 1"|false|0`,
		`t200003:item:1|Item 1|""|true|0`,
		`t200003:item:2|Item 2|""|false|0`,
		"t200004|Abandoned" + closed,
		"t200004:item:1|Item 1" + closed,
		"t200004:item:2|Item 2" + closed,
		`t200005|Text only|"Line 1\nLine 2"|false|0`,
	}
	if g, w := strings.Join(got, "\n"), strings.Join(want, "\n"); g != w {
		t.Fatalf("got\n%s\nwant\n%s", g, w)
	}
}

func TestTickTickChecklistMarks(t *testing.T) {
	for content, want := range map[string]string{
		"":                            `"" []`,
		"▫ One\r▪ Two\r\n▫":           `"" [{false One} {true Two}]`,
		"- [x] One\n[ ] Two":          `"" [{true One} {false Two}]`,
		"Tick [x] when done\n▫One":    `"Tick [x] when done" [{false One}]`,
		"Before\n▫One\n\n▫Two\nAfter": `"Before\n\nAfter" [{false One} {false Two}]`,
	} {
		text, items := tickTickChecklist(content)
		if got := fmt.Sprintf("%q %v", text, items); got != want {
			t.Errorf("%q: got %s, want %s", content, got, want)
		}
	}
}

func TestTickTickChecklistOverRowLimit(t *testing.T) {
	data := "Folder Name,List Name,Title,Kind,Tags,Content,taskId\n" +
		",Inbox,Big,CHECKLIST,,\"" + strings.Repeat("▫a", MaxRows) + "\",t1\n"
	if _, err := parseWith(t, []byte(data), func(o *Options) { o.Format = tickTickFormat }); err == nil {
		t.Fatal("a checklist over the row limit was accepted")
	}
}
