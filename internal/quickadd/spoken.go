package quickadd

import "strings"

// Label is the slice of a label a spoken "label urgent" needs
// (quick-add-spoken-tokens).
type Label struct {
	Name      string   `json:"name"`
	DeletedAt *float64 `json:"deleted_at,omitempty"`
}

// spokenNameWords is the longest name a spoken attribute can have, in words.
const spokenNameWords = 6

// spokenHit is a spoken project or label: its value (a project id or a label
// name), the tokens it took and its span.
type spokenHit struct {
	label    bool
	value    string
	from, to int
	span     Span
}

// foldedWords folds the tokens [from, to) like a project name, closing
// punctuation dropped ("Home." → "home"); "" when one is quoted.
func (p *parser) foldedWords(from, to int) string {
	var b strings.Builder
	for k := from; k < to; k++ {
		if p.tokens[k].quoted {
			return ""
		}
		b.WriteString(foldName(strings.TrimRight(p.tokens[k].text, ".,;:!?")))
	}
	return b.String()
}

// spokenAt reads a project or label word at token i followed by the longest
// existing name (quick-add-spoken-tokens). Only a whole name counts: a spoken
// prefix is not guessed.
func (p *parser) spokenAt(i int) (spokenHit, bool) {
	for _, label := range []bool{false, true} {
		n := wordsAt(p.tokens, i, p.dctx, func(v *Vocab) []string {
			if label {
				return v.LabelWords
			}
			return v.ProjectWords
		})
		if n == 0 {
			continue
		}
		for size := min(spokenNameWords, len(p.tokens)-i-n); size >= 1; size-- {
			want := p.foldedWords(i+n, i+n+size)
			if want == "" {
				continue
			}
			hit := spokenHit{label: label, from: i, to: i + n + size, span: p.span(i, i+n+size)}
			if !label {
				// The same ranking as `#name`, but the whole name.
				if pr := matchProject("#"+want, p.ctx.Projects); pr != nil && foldName(pr.Name) == want {
					hit.value = pr.ID
					return hit, true
				}
				continue
			}
			for _, l := range p.ctx.Labels {
				if l.DeletedAt == nil && foldName(l.Name) == want {
					hit.value = l.Name
					return hit, true
				}
			}
		}
	}
	return spokenHit{}, false
}

// applySpoken keeps the spoken phrases after the last title word: the first
// project unless the line has a #project, and each label not already typed.
// The others stay in the title (quick-add-spoken-tokens).
func (p *parser) applySpoken() {
	for _, h := range p.spoken {
		if p.titleEnd > h.from {
			continue
		}
		if !h.label {
			if !p.project.set {
				p.project = found{h.value, h.span, true}
			}
			continue
		}
		dup := false
		for _, l := range p.labels {
			if foldName(l.value) == foldName(h.value) {
				dup = true
				break
			}
		}
		if !dup {
			p.labels = append(p.labels, found{h.value, h.span, true})
		}
	}
}
