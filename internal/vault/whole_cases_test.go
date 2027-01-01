package vault

import (
	"fmt"
	"strings"
)

// The whole-vault cases of the shared sync vectors (OpenSpec change
// obsidian-whole-vault): folders as projects, lines that stay in their notes,
// only changed lines rewritten, and the safety rules.

func init() {
	vxCases = append(vxCases, wholeCases...)
}

const wholeDaily = `---
tags: [daily]
---
# Monday

Slept badly. Things to do:

- [ ] Call the bank 📅 2026-11-03
- [ ] Buy *milk*   
* a plain bullet
	- [ ] Pack the bag

` + "```" + `
- [ ] not a task, it is code
` + "```" + `
> - [ ] not a task, it is quoted
`

const wholeMeeting = "Notes from the call.\r\n\r\n- [ ] Send the offer ⏫ #sales\r\n  - [ ] Ask legal\r\n- [x] Book the room ✅ 2026-11-01\r\n"

var wholeCases = []vxDef{
	{name: "whole-first-sync", desc: "a whole vault: folders become projects (an existing one of the same name is used), lines get an id and keep every other byte, code and quotes are left alone, the app's tasks go to OpenTodo.md; a second sync changes nothing",
		run: func(r *vxRec) {
			r.project("p-work", "Work", nil)
			r.task("t-report", "Write the report", "p-work", nil)
			r.task("t-stamps", "Buy stamps", "", nil)
			r.write("Journal/2026-11-02.md", wholeDaily)
			r.write("Work/Acme/Meeting.md", wholeMeeting)
			r.write("Ideas.md", "- [ ] Learn the cello\n")
			r.write("Reading.md", "Just prose, no tasks.\n")
			r.sync(vxOpts{name: "init", init: true, whole: true, device: "vault:vectors"})
			r.sync(vxOpts{name: "idle"})
		}},
	{name: "whole-edits", desc: "a whole vault: a ticked line reaches the app, a task changed in the app rewrites only its line, a task moved in the app gets [project:: …], a line with [project:: …] goes to that project, a note moved to another folder moves its tasks",
		run: func(r *vxRec) {
			r.project("p-home", "Home", nil)
			r.write("Work/Plan.md", "# Plan\n\n- [ ] Draft the plan\n  keep it short\n- [ ] Review it\n- [ ] Fix the boiler [project:: Home]\n\nThe end.\n")
			r.write("Life/Errands.md", "- [ ] Post the letter\n")
			r.sync(vxOpts{name: "init", init: true, whole: true, device: "vault:vectors"})
			plan := r.read("Work/Plan.md")
			idOf := func(text, title string) string {
				for l := range strings.SplitSeq(text, "\n") {
					if strings.Contains(l, title) {
						_, rest, _ := strings.Cut(l, markID+" ")
						return strings.Fields(rest)[0]
					}
				}
				r.t.Fatalf("no line %q", title)
				return ""
			}
			draft, review := idOf(plan, "Draft the plan"), idOf(plan, "Review it")
			r.replace("Work/Plan.md", "- [ ] Draft the plan", "- [x] Draft the plan")
			r.put("task", review, map[string]any{"title": "Review it twice", "priority": 1})
			r.sync(vxOpts{name: "both"})
			r.put("task", review, map[string]any{"project_id": "p-home"})
			r.sync(vxOpts{name: "moved-in-app"})
			r.write("Home/Errands.md", r.read("Life/Errands.md"))
			r.remove("Life/Errands.md")
			r.sync(vxOpts{name: "note-moved"})
			_ = draft
		}},
	{name: "whole-settings", desc: "a whole vault reads Obsidian's settings: the templates folder and excluded files are never read, and with the Tasks global filter only lines with the tag are tasks; a task made in the app gets the tag",
		run: func(r *vxRec) {
			r.write(".obsidian/templates.json", `{"folder": "Templates"}`)
			r.write(".obsidian/app.json", `{"userIgnoreFilters": ["Archive/"]}`)
			r.write(".obsidian/plugins/obsidian-tasks-plugin/data.json", `{"globalFilter": "#task"}`)
			r.write("Templates/Daily.md", "- [ ] #task Review the day\n")
			r.write("Archive/Old.md", "- [ ] #task Old thing\n")
			r.write("Notes/Shopping.md", "- [ ] Apples\n- [ ] #task Fix the bike\n")
			r.task("t-app", "Made in the app", "", nil)
			r.sync(vxOpts{name: "init", init: true, whole: true, device: "vault:vectors"})
		}},
	{name: "whole-trash-brake", desc: "a whole vault stops before trashing more than 20 tasks at once and changes nothing; allowed, it trashes them; a few removed lines trash their tasks as usual",
		run: func(r *vxRec) {
			var b strings.Builder
			for i := 1; i <= 25; i++ {
				fmt.Fprintf(&b, "- [ ] Chore %d\n", i)
			}
			r.write("Chores/List.md", b.String())
			r.write("Chores/Few.md", "- [ ] Keep me\n- [ ] Drop me\n")
			r.sync(vxOpts{name: "init", init: true, whole: true, device: "vault:vectors"})
			few := r.read("Chores/Few.md")
			r.write("Chores/Few.md", strings.SplitAfter(few, "\n")[0])
			r.sync(vxOpts{name: "one-removed"})
			r.write("Chores/List.md", "Nothing left.\n")
			r.sync(vxOpts{name: "brake"})
			r.sync(vxOpts{name: "allowed", allowTrash: true})
		}},
	{name: "whole-safety", desc: "a whole vault keeps what the app cannot say on a new line; a read-only run leaves edited notes to the next sync; a note gone from the vault trashes its tasks and they come back with its lines; an excluded or too big note keeps its lines; a code block left open hides lines only until it is closed",
		run: func(r *vxRec) {
			r.write("Work/Deps.md", "- [ ] Ship it ⛔ abc123 ➕ 2026-11-01 📅 2026-02-30 #a #A\n- [x] Done long ago\n")
			r.write("Home/List.md", "- [ ] Water the plants\n- [ ] Call mum\n")
			r.write("Big/Notes.md", "- [ ] Keep me as I am\n")
			r.sync(vxOpts{name: "init", init: true, whole: true, device: "vault:vectors"})
			r.replace("Home/List.md", "- [ ] Water the plants", "- [x] Water the plants, done in the vault")
			r.sync(vxOpts{name: "read-only", readOnly: true})
			r.sync(vxOpts{name: "after-read-only"})
			list := r.read("Home/List.md")
			r.remove("Home/List.md")
			r.sync(vxOpts{name: "note-gone"})
			r.write("Home/List.md", list)
			r.sync(vxOpts{name: "note-back"})
			r.write("Home/List.md", "```\n"+list)
			r.sync(vxOpts{name: "fence-open"})
			r.write("Home/List.md", list)
			r.sync(vxOpts{name: "fence-closed"})
			r.write(".obsidian/app.json", `{"userIgnoreFilters": ["Big/"]}`)
			r.sync(vxOpts{name: "excluded"})
			deps := r.read("Work/Deps.md")
			_, rest, _ := strings.Cut(deps, markID+" ")
			ship := strings.Fields(rest)[0]
			r.replace("Work/Deps.md", "#a #A", "#a #A ^blk")
			r.sync(vxOpts{name: "block-id"})
			r.put("task", ship, map[string]any{"priority": 1})
			r.sync(vxOpts{name: "changed-in-app"})
			r.write("Work/Copy.md", r.read("Home/List.md"))
			r.sync(vxOpts{name: "note-copied"})
			r.replace("Home/List.md", "Call mum", "Call mum back")
			_, rest, _ = strings.Cut(r.read("Home/List.md"), "Call mum back "+markID+" ")
			r.put("task", strings.Fields(rest)[0], map[string]any{"title": "Call mum tonight"})
			r.sync(vxOpts{name: "conflict"})
		}},
	{name: "whole-sent-lines", desc: "a whole vault: a line sent before with Send line (it carries [opentodo:: <link>] and no id) gets the id of the task it sent and the task's values, as the app has them; a line ticked in the vault completes it; a second line linking the same task, or one linking a task not in the account, is a new task; nothing goes to OpenTodo.md for them; a task moved to the Inbox in the app gets [project:: Inbox]",
		run: func(r *vxRec) {
			r.project("p-work", "Work", nil)
			r.task("t-bob", "Call Bob", "", map[string]any{"due": map[string]any{"date": "2026-11-03"}})
			r.task("t-deck", "Send the deck", "p-work", map[string]any{"completed_at": ms("2026-10-30 08:00")})
			r.task("t-milk", "Buy milk", "", nil)
			r.write("Work/Acme/Meeting.md", "Notes.\n\n- [ ] Call Bob tomorrow [opentodo:: https://todo.example.com/?task=t-bob]\n- [ ] Send the deck [opentodo:: https://todo.example.com/?task=t-deck]\n- [x] Buy milk [opentodo:: https://todo.example.com/?task=t-milk]\n- [ ] Call Bob again [opentodo:: https://todo.example.com/?task=t-bob]\n- [ ] Not ours [opentodo:: https://todo.example.com/?task=t-none]\n")
			r.sync(vxOpts{name: "init", init: true, whole: true, device: "vault:vectors"})
			r.sync(vxOpts{name: "idle"})
			r.replace("Work/Acme/Meeting.md", "- [ ] Call Bob [opentodo::", "- [x] Call Bob [opentodo::")
			r.sync(vxOpts{name: "ticked-after"})
			r.put("task", "t-deck", map[string]any{"project_id": nil})
			r.sync(vxOpts{name: "moved-to-inbox"})
		}},
	{name: "whole-note-project", desc: "a whole vault: a note's project property puts its lines that name no project in that project, and its folder is not made a project for it; a line's own [project:: …] wins; a task moved away in the app gets [project:: …] and loses it when moved back; a property naming no project warns and the folder is used; the property is never written",
		run: func(r *vxRec) {
			r.project("p-clients", "Clients", nil)
			r.project("p-acme", "Acme", map[string]any{"parent_id": "p-clients"})
			r.project("p-home", "Home", map[string]any{"position": 2000})
			r.write("Meetings/Acme call.md", "---\ntags: [meeting]\nproject: \"Clients/Acme\"\n---\n# Call\n\n- [ ] Send the offer\n  - [ ] Ask legal\n- [ ] Book the demo\n- [ ] Fix the boiler [project:: Home]\n")
			r.write("Meetings/Other.md", "---\nproject: Nowhere\n---\n- [ ] Water the plants\n")
			r.write("Notes/Idea.md", "project: Acme\n\n- [ ] Not a property\n")
			r.sync(vxOpts{name: "init", init: true, whole: true, device: "vault:vectors"})
			_, rest, _ := strings.Cut(r.read("Meetings/Acme call.md"), "Book the demo "+markID+" ")
			demo := strings.Fields(rest)[0]
			r.put("task", demo, map[string]any{"project_id": "p-home"})
			r.sync(vxOpts{name: "moved-away"})
			r.put("task", demo, map[string]any{"project_id": "p-acme"})
			r.sync(vxOpts{name: "moved-back"})
			r.sync(vxOpts{name: "idle"})
		}},
	{name: "whole-line-breaks", desc: "a whole vault: a line break in a title or a project's name set in the app is a space in the note, so a task never writes a second line",
		run: func(r *vxRec) {
			r.project("p-home", "Home", nil)
			r.project("p-club", "Club\n- [ ] not a task", map[string]any{"position": 2000})
			r.write("Home/List.md", "- [ ] Water the plants\n")
			r.sync(vxOpts{name: "init", init: true, whole: true, device: "vault:vectors"})
			_, rest, _ := strings.Cut(r.read("Home/List.md"), markID+" ")
			plants := strings.Fields(rest)[0]
			r.put("task", plants, map[string]any{"title": "Water\r\n\n```dataviewjs\n- [ ] the plants", "project_id": "p-club"})
			r.task("t-new", "From the app\n# Heading", "p-home", nil)
			r.sync(vxOpts{name: "changed-in-app"})
			r.sync(vxOpts{name: "idle"})
		}},
	{name: "whole-deletions", desc: "a whole vault: a task trashed in the app loses its line and nothing else of the note; an edited line goes to the conflicts; a restored task goes to OpenTodo.md; a line deleted from a note without a last line end trashes its task at once; more than 20 lines to take out stop the sync until allowed",
		run: func(r *vxRec) {
			r.write("Work/Plan.md", "# Plan\n\n- [ ] Draft\n  text under it\n- [ ] Review\n- [ ] Parent\n  - [ ] Child\n- [ ] Call Anna\n\nThe end, without a line end")
			r.sync(vxOpts{name: "init", init: true, whole: true, device: "vault:vectors"})
			idOf := func(p, title string) string {
				for l := range strings.SplitSeq(r.read(p), "\n") {
					if strings.Contains(l, title) {
						_, rest, _ := strings.Cut(l, markID+" ")
						return strings.Fields(rest)[0]
					}
				}
				r.t.Fatalf("no line %q", title)
				return ""
			}
			draft, review := idOf("Work/Plan.md", "Draft"), idOf("Work/Plan.md", "Review")
			r.put("task", draft, map[string]any{"deleted_at": r.now})
			r.sync(vxOpts{name: "trashed-in-app"})
			r.replace("Work/Plan.md", "- [ ] Review", "- [x] Review")
			r.put("task", review, map[string]any{"deleted_at": r.now})
			r.sync(vxOpts{name: "trashed-while-edited"})
			r.put("task", idOf("Work/Plan.md", "Parent"), map[string]any{"deleted_at": r.now})
			r.put("task", idOf("Work/Plan.md", "Child"), map[string]any{"deleted_at": r.now})
			r.sync(vxOpts{name: "parent-and-child"})
			r.put("task", draft, map[string]any{"deleted_at": nil})
			r.sync(vxOpts{name: "restored-in-app"})
			var keep []string
			for l := range strings.SplitSeq(r.read("Work/Plan.md"), "\n") {
				if !strings.Contains(l, "Call Anna") {
					keep = append(keep, l)
				}
			}
			r.write("Work/Plan.md", strings.Join(keep, "\n"))
			r.sync(vxOpts{name: "deleted-in-note"})
			var b strings.Builder
			for i := 1; i <= 21; i++ {
				fmt.Fprintf(&b, "- [ ] Chore %d\n", i)
			}
			r.write("Chores/List.md", b.String())
			r.sync(vxOpts{name: "chores"})
			for i := 1; i <= 21; i++ {
				r.put("task", idOf("Chores/List.md", fmt.Sprintf("Chore %d ", i)), map[string]any{"deleted_at": r.now})
			}
			r.sync(vxOpts{name: "dry", dryRun: true})
			r.sync(vxOpts{name: "brake"})
			r.sync(vxOpts{name: "allowed", allowTrash: true})
		}},
	{name: "whole-deletions-edges", desc: "a whole vault: a cut last line of a CRLF note takes its line end with it; a server restored from a backup is seeded again without the brake; lines of tasks trashed in the app count for the brake in a note renamed meanwhile",
		run: func(r *vxRec) {
			r.write("Crlf.md", "intro\r\n- [ ] Last")
			var b strings.Builder
			for i := 1; i <= 21; i++ {
				fmt.Fprintf(&b, "- [ ] Item %d\n", i)
			}
			r.write("Old/List.md", b.String())
			r.sync(vxOpts{name: "init", init: true, whole: true, device: "vault:vectors"})
			_, rest, _ := strings.Cut(r.read("Crlf.md"), markID+" ")
			r.put("task", strings.Fields(rest)[0], map[string]any{"deleted_at": r.now})
			r.sync(vxOpts{name: "crlf-cut"})
			r.sync(vxOpts{name: "restored-server", reset: true, generation: "g2"})
			list := r.read("Old/List.md")
			for l := range strings.SplitSeq(list, "\n") {
				if _, rest, ok := strings.Cut(l, markID+" "); ok {
					r.put("task", strings.Fields(rest)[0], map[string]any{"deleted_at": r.now})
				}
			}
			r.write("Old/Moved.md", list)
			r.remove("Old/List.md")
			r.sync(vxOpts{name: "renamed"})
			r.sync(vxOpts{name: "allowed", allowTrash: true})
		}},
}
