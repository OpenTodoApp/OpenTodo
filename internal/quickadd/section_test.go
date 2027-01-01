package quickadd

import "testing"

// GitHub issue #3784: `#Project/Section` adds to that section of the project.
func TestProjectSectionToken(t *testing.T) {
	ctx := Context{Today: "2026-10-09", Now: "10:00", Languages: []string{"en"},
		Projects: []Project{{ID: "p-home", Name: "Home"}, {ID: "p-kit", Name: "Kitchen", ParentID: "p-home"}},
		Sections: []Section{{ID: "s-buy", Name: "To buy", ProjectID: "p-home"}, {ID: "s-x", Name: "Later", ProjectID: "p-kit"}}}
	for _, c := range []struct{ line, project, section, title string }{
		{"milk #Home/To_buy", "p-home", "s-buy", "milk"},
		{"milk #home/to-buy", "p-home", "s-buy", "milk"},
		{"pans #Home/Kitchen", "p-kit", "", "pans"},
		{"pans #Home/Kitchen/Later", "p-kit", "s-x", "pans"},
		{"milk #Home/Nowhere", "", "", "milk #Home/Nowhere"},
	} {
		r := Parse(c.line, ctx)
		if r.ProjectID != c.project || r.SectionID != c.section || r.Title != c.title {
			t.Errorf("%q: got project %q section %q title %q", c.line, r.ProjectID, r.SectionID, r.Title)
		}
	}
}
