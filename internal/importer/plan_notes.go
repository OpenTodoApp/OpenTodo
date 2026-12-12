package importer

import (
	"regexp"
	"strings"
)

// Notes from other apps (OpenSpec change notes-import): a row of kind note
// becomes a standalone note with its title, its Markdown text, its tags as
// labels and the target project (a personal note without one). Wiki links
// between notes of the same file become links to the imported notes (D3).

// notes plans the note rows; their changes follow the tasks'.
func (fp *foreignPlan) notes() {
	pl := fp.pl
	type planned struct {
		row int
		id  string
	}
	var todo []planned
	byTitle := map[string]string{}
	for i, row := range fp.rows {
		if row.Kind != KindNote {
			continue
		}
		res := &pl.results[i]
		if row.Err != "" {
			res.Outcome, res.Reason = OutcomeError, row.Err
			continue
		}
		if _, ok := pl.remembered(KindNote, row.SourceID); ok {
			res.Outcome, res.Reason = OutcomeSkip, ReasonAlreadyImported
			continue
		}
		id := pl.newID()
		todo = append(todo, planned{i, id})
		if key := strings.ToLower(strings.TrimSpace(row.Title)); key != "" {
			if _, dup := byTitle[key]; !dup {
				byTitle[key] = id
			}
		}
	}
	for _, p := range todo {
		row, res := fp.rows[p.row], &pl.results[p.row]
		projectID, _, _ := pl.resolveProject(row, fp.projBySource, fp.projByFileName, res)
		created := row.CreatedAt
		if created <= 0 {
			created = pl.now
		}
		fields := []field{
			{"title", raw(strings.TrimSpace(row.Title))},
			{"description", raw(wikiLinks(row.Description, byTitle))},
			{"position", raw(created)},
			{"created_at", raw(created)},
		}
		if projectID != "" {
			fields = append(fields, field{"project_id", raw(projectID)})
		}
		if err := validateFields(KindNote, p.id, append(fields, field{"labels", raw(nonNil(row.Labels))})); err != nil {
			res.Outcome, res.Reason = OutcomeError, err.Error()
			continue
		}
		labelIDs := make([]string, 0, len(row.Labels))
		for _, n := range row.Labels {
			labelIDs = append(labelIDs, pl.labelID(n))
		}
		fields = append(fields, field{"labels", raw(labelIDs)})
		if projectID != "" {
			pl.markProjectUsed(projectID)
		}
		res.Outcome = OutcomeCreate
		fp.noteChanges = append(fp.noteChanges, &change{entity: KindNote, id: p.id, fields: fields, created: true, sourceID: row.SourceID})
	}
}

// wikiRE matches [[Title]], [[Title#Heading]] and [[Title|shown text]], and an
// embed (![[file]]), which wikiLinks leaves as it is.
var wikiRE = regexp.MustCompile(`(!?)\[\[([^\[\]|#\n]+)(#[^\[\]|\n]*)?(?:\|([^\[\]\n]+))?\]\]`)

// wikiLinks turns wiki links to notes of the same file into links to them
// ([text](?note=id)); a link to a note not in the file becomes its plain text.
func wikiLinks(text string, byTitle map[string]string) string {
	if !strings.Contains(text, "[[") {
		return text
	}
	return wikiRE.ReplaceAllStringFunc(text, func(m string) string {
		g := wikiRE.FindStringSubmatch(m)
		if g[1] == "!" {
			return m
		}
		target, shown := strings.TrimSpace(g[2]), strings.TrimSpace(g[4])
		if shown == "" {
			shown = target
		}
		if id, ok := byTitle[strings.ToLower(target)]; ok {
			return "[" + shown + "](?note=" + id + ")"
		}
		return shown
	})
}
