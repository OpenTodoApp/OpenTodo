package quickadd

import (
	"sort"

	"github.com/OpenTodoApp/opentodo/internal/recurrence"
	"github.com/OpenTodoApp/opentodo/internal/sector"
)

// Context is the reference state of one parse (ParseContext in parse.ts).
type Context struct {
	// probe marks a second reading that only asks which words a pair of quotes keeps from being read.
	probe bool
	Today string `json:"today"` // YYYY-MM-DD
	Now   string `json:"now"`   // HH:MM
	// DayStart is the day start in minutes after midnight (day-boundary): a Now
	// before it is the calendar day after a logical Today.
	DayStart int `json:"dayStart,omitempty"`
	// RollPastTime false keeps a time already past on Today (rollPastTime in
	// parse.ts): routine runs read times on the run's day. Nil means true.
	RollPastTime *bool     `json:"rollPastTime,omitempty"`
	Languages    []string  `json:"languages"`
	Projects     []Project `json:"projects"`
	// Labels are the account's labels, for a spoken "label urgent"
	// (quick-add-spoken-tokens); without them the phrase stays text.
	Labels        []Label `json:"labels,omitempty"`
	DayMonthOrder string  `json:"dayMonthOrder,omitempty"` // DM | MD; the first language's when empty
	WeekStart     *int    `json:"weekStart,omitempty"`     // 0 = Sunday; Monday when nil
	// DayParts reads the part phrases (OpenSpec change day-parts, D5): the
	// account's Day parts preference.
	DayParts bool `json:"dayParts,omitempty"`
	// Energy reads the `~deep` tokens (OpenSpec change task-energy, D4): the
	// account's Energy levels preference.
	Energy bool `json:"energy,omitempty"`
	// EnergyOwn is the person's name for the level below Low (own-energy-level
	// D3): with Energy, `~name` or a prefix of it reads as minimal.
	EnergyOwn string `json:"energyOwn,omitempty"`
	// Sectors reads the time sector phrases (OpenSpec change time-sectors, D8):
	// the account's Time sectors switch.
	Sectors bool `json:"sectors,omitempty"`
	// Links reads http(s) URLs as link attachments (quick-add-links D1), for the
	// callers that attach them; routines leave it off.
	Links bool `json:"links,omitempty"`
	// ProjectID is the project the field adds to when the line names none (the
	// list's project); an `&name` resolves among its members then
	// (quick-add-assignee D2).
	ProjectID string `json:"projectId,omitempty"`
	// Members are the people the caller may assign in each project it lists,
	// only the projects the field offers (quick-add-assignee D2).
	Members []Member `json:"members,omitempty"`
}

// Due is a floating due date with an optional time.
type Due struct {
	Date string `json:"date"`
	Time string `json:"time,omitempty"`
}

// Result is what a line sets (ParseResult in parse.ts, without the chips).
type Result struct {
	Title    string `json:"title"`
	Due      *Due   `json:"due"`
	Deadline string `json:"deadline,omitempty"`
	Someday  bool   `json:"someday,omitempty"`
	// StartDate and StartTime come from a start phrase ("start friday 9am",
	// quick-add-start): the task's start and the time it begins, or "".
	StartDate string `json:"startDate,omitempty"`
	StartTime string `json:"startTime,omitempty"`
	// Sector is the time sector from a sector phrase on a line without a date
	// (time-sectors D8), resolved on Today with WeekStart.
	Sector  string `json:"sector,omitempty"`
	Evening bool   `json:"evening,omitempty"`
	// DayPart is "morning" or "afternoon" from a part phrase (day-parts D5).
	DayPart   string   `json:"dayPart,omitempty"`
	ProjectID string   `json:"projectId,omitempty"`
	Labels    []string `json:"labels"`
	Priority  int      `json:"priority,omitempty"`
	// Energy is "deep", "medium", "low" or "minimal" from a `~` token, the last one on
	// the line (task-energy D4).
	Energy          string `json:"energy,omitempty"`
	EstimateMinutes int    `json:"estimateMinutes,omitempty"`
	// SpentMinutes is time already spent from a `30m/2h` token (time-tracking
	// D10): one closed time entry ending at creation.
	SpentMinutes int        `json:"spentMinutes,omitempty"`
	Recurrence   string     `json:"recurrence,omitempty"`
	Reminders    []Reminder `json:"reminders"`
	// Links are the URLs to attach, in line order (quick-add-links), only with
	// Context.Links; nil when the line has none.
	Links []string `json:"links,omitempty"`
	// AssigneeID is the member an `&name` token named in the line's target
	// project (quick-add-assignee); "" when none.
	AssigneeID string `json:"assigneeId,omitempty"`
}

func spanOf(line string, tokens []token, from, to int) Span {
	s, e := tokens[from].start, tokens[to-1].end
	return Span{s, e, line[s:e]}
}

func newCtx(ctx Context) *dateCtx {
	vocabs := vocabsFor(ctx.Languages)
	order := ctx.DayMonthOrder
	if order == "" {
		order = vocabs[0].DayMonthOrder
	}
	ws := 1
	if ctx.WeekStart != nil {
		ws = *ctx.WeekStart
	}
	return &dateCtx{today: ctx.Today, now: ctx.Now, vocabs: vocabs, dayMonthOrder: order, weekStart: ws, dottedAt: -1}
}

// Parse reads a quick-add line. Pure: the result depends only on the line and ctx.
func Parse(line string, ctx Context) Result {
	r, _ := ParseMarked(line, ctx)
	return r
}

// Mark is one recognised attribute and the span of the line it came from, in
// line order: the chips a client previews (OpenSpec change extension-v2, D1).
// Kind is date, time, deadline, start, evening, daypart, someday, project, label,
// priority, energy, estimate, recurrence, reminder, link or assignee.
type Mark struct {
	Kind string
	Span Span
}

// ParseMarked is Parse plus the spans of what it recognised.
func ParseMarked(line string, ctx Context) (Result, []Mark) {
	dctx := newCtx(ctx)
	dctx.dashRanges = true // a quick-add line (dash-ranges D1)
	p := &parser{line: line, ctx: ctx, dctx: dctx, titleEnd: -1}
	for _, v := range p.dctx.vocabs {
		p.bareHourIsTime = p.bareHourIsTime || v.HourSuffixH
	}
	var quotes []Span
	p.tokens, quotes = tokenize(line)
	if ctx.Links {
		p.links = findLinks(line, p.tokens)
	}
	for i := 0; i < len(p.tokens); {
		i = p.step(i)
	}
	p.applyNow()
	p.applySpoken()
	// A time range's length is the estimate unless the line types one (quick-add-time-ranges D1).
	if p.estimate.value == 0 && p.timeV.minutes > 0 {
		p.estimate.value, p.estimate.span = p.timeV.minutes, p.timeV.span
	}
	if !ctx.probe {
		quotes = protectingQuotes(line, ctx, quotes)
	}
	r := p.result(quotes)
	return r, p.marks(r)
}

// protectingQuotes keeps the quote pairs that keep something from being read: the line read
// again without a pair's quotes gives a mark inside them. The quotes of the other pairs are
// ordinary characters of the title (#4069). Pairs come in order, opening then closing.
func protectingQuotes(line string, ctx Context, quotes []Span) []Span {
	var out []Span
	for k := 0; k+1 < len(quotes); k += 2 {
		open, closing := quotes[k], quotes[k+1]
		probe := line[:open.Start] + " " + line[open.End:closing.Start] + " " + line[closing.End:]
		c := ctx
		c.probe = true
		_, marks := ParseMarked(probe, c)
		for _, m := range marks {
			if m.Span.Start >= open.Start && m.Span.End <= closing.End {
				out = append(out, open, closing)
				break
			}
		}
	}
	return out
}

// marks lists the recognised spans in line order; a literal recurrence (one that
// sets nothing) and the Someday words of a dated task are not marks.
func (p *parser) marks(r Result) []Mark {
	var out []Mark
	add := func(kind string, s Span, ok bool) {
		if ok {
			out = append(out, Mark{kind, s})
		}
	}
	add("date", p.date.span, p.date.set && (p.evening == nil || p.date.span != *p.evening) && (!p.dayPart.set || p.date.span != p.dayPart.span))
	add("time", p.timeV.span, p.timeV.set)
	add("deadline", p.deadline.span, p.deadline.set)
	add("start", p.start.span, p.start.set)
	if p.evening != nil {
		add("evening", *p.evening, true)
	}
	add("daypart", p.dayPart.span, p.dayPart.set)
	if p.someday != nil {
		add("someday", *p.someday, r.Someday)
	}
	add("sector", p.sector.span, p.sector.set && r.Sector != "")
	add("project", p.project.span, p.project.set)
	for _, l := range p.labels {
		add("label", l.span, true)
	}
	add("priority", p.priority.span, p.priority.value > 0)
	for _, e := range p.energies {
		add("energy", e.span, true)
	}
	add("estimate", p.estimate.span, p.estimate.value > 0)
	add("recurrence", p.rec.span, p.rec.set)
	for _, m := range p.reminders {
		add("reminder", m.span, true)
	}
	for _, l := range p.links {
		add("link", l.span, true)
	}
	add("assignee", p.assignee.span, p.assignee.set)
	sort.SliceStable(out, func(a, b int) bool { return out[a].Span.Start < out[b].Span.Start })
	return out
}

// found is one recognised value and the span of the line it came from.
type found struct {
	value string
	span  Span
	set   bool
}

// parser is the state of one Parse call: the tokens and what was recognised.
type parser struct {
	line           string
	ctx            Context
	dctx           *dateCtx
	bareHourIsTime bool
	tokens         []token

	date, deadline, project, rec found
	// start is a start phrase's date and startTime its time (quick-add-start).
	start     found
	startTime string
	// dateBare marks a date from a month name alone, which a later complete
	// date phrase replaces (quick-add-month-and-every-other D1); recStart is the
	// date of a start phrase next to the rule (quick-add-weekday-recurrence D3).
	dateBare bool
	// dateEnd is the token after the date phrase, where a dotted time needs no "at" word (#3870).
	dateEnd  int
	recStart string
	// dayPart is Morning or Afternoon (day-parts D5); Evening is evening.
	dayPart found
	// sector is the time sector a sector phrase means (time-sectors D8).
	sector found
	timeV  struct {
		value, date string
		minutes     int // a range's length (quick-add-time-ranges D1)
		span        Span
		set         bool
	}
	priority, estimate struct {
		value int
		span  Span
	}
	spent            int
	evening, someday *Span
	labels           []found
	// energies are the `~` tokens; every one leaves the title and the last
	// one is the value (task-energy D4).
	energies  []found
	reminders []struct {
		value Reminder
		span  Span
	}
	// links are the link tokens by index (quick-add-links D1).
	links map[int]found
	// people are the `&name` tokens, folded, in line order; assignee is the
	// first that names a member of the target project (quick-add-assignee D3).
	people   []found
	assignee found
	// nowWord is the first now word and nowFrom its token; titleEnd is the
	// last token left as text, so a now word counts only as the last title
	// word (quick-add-now).
	nowWord  found
	nowFrom  int
	titleEnd int
	// spoken are the spoken "project Home" / "label urgent" phrases, kept
	// like a now word only after the last title word (quick-add-spoken-tokens).
	spoken []spokenHit
}

// applyNow makes a now word the due: the current minute on the calendar day of
// now, when it is the last title word and the line names no other date, time or
// rule (quick-add-now). A due with its own date is not moved by today().
func (p *parser) applyNow() {
	if !p.nowWord.set || p.ctx.Now == "" || p.date.set || p.timeV.set || p.rec.set || p.titleEnd >= p.nowFrom {
		return
	}
	day := p.ctx.Today
	if minutesOf(p.ctx.Now) < p.ctx.DayStart {
		day = addDays(day, 1)
	}
	p.timeV.value, p.timeV.date, p.timeV.span, p.timeV.set = p.ctx.Now, day, p.nowWord.span, true
}

func (p *parser) span(from, to int) Span { return spanOf(p.line, p.tokens, from, to) }

// step reads what starts at token i and returns the index of the next token
// to read.
func (p *parser) step(i int) int {
	if _, link := p.links[i]; link || p.tokens[i].quoted {
		if p.tokens[i].quoted {
			p.titleEnd = i
		}
		return i + 1
	}
	if next, ok := p.attribute(i); ok {
		return next
	}
	if h, ok := p.spokenAt(i); ok {
		p.spoken = append(p.spoken, h)
		return h.to
	}
	return p.phrase(i)
}

// attribute matches the single-token attributes (project, label, priority,
// estimate), a deadline and the evening words at token i.
func (p *parser) attribute(i int) (int, bool) {
	t, tokens, dctx := p.tokens[i], p.tokens, p.dctx
	one := p.span(i, i+1)
	if !p.project.set && len(t.text) > 1 && t.text[0] == '#' {
		if pr := matchProject(t.text, p.ctx.Projects); pr != nil {
			p.project = found{pr.ID, one, true}
			return i + 1, true
		}
	}
	if q := memberQuery(t.text); q != "" {
		p.people = append(p.people, found{q, one, true})
		return i + 1, true
	}
	if l, ok := matchLabel(t.text); ok {
		p.labels = append(p.labels, found{l, one, true})
		return i + 1, true
	}
	if p.ctx.Energy {
		if e := matchEnergy(t.text, p.ctx.EnergyOwn); e != "" {
			p.energies = append(p.energies, found{e, one, true})
			return i + 1, true
		}
	}
	if p.priority.value == 0 {
		if pr := matchPriority(t.text); pr > 0 {
			p.priority.value, p.priority.span = pr, one
			return i + 1, true
		}
	}
	if p.estimate.value == 0 {
		if spent, est, ok := matchSpent(t.text); ok {
			p.estimate.value, p.estimate.span, p.spent = est, one, spent
			return i + 1, true
		}
		if m := matchDuration(t.text, p.bareHourIsTime); m > 0 {
			p.estimate.value, p.estimate.span = m, one
			return i + 1, true
		}
	}
	if !p.deadline.set {
		if dl := matchDeadlineAt(tokens, i, dctx); dl != nil {
			p.deadline = found{dl.date, p.span(dl.from, dl.to), true}
			next := dl.to
			if tm := matchTimeAt(tokens, dl.to, dctx); tm != nil {
				next = tm.to
			}
			return next, true
		}
	}
	if !p.start.set {
		if sm := matchStartAt(tokens, i, dctx); sm != nil {
			p.start, p.startTime = found{sm.date, p.span(sm.from, sm.to), true}, sm.time
			return sm.to, true
		}
	}
	if next, ok := p.thisPart(i); ok {
		return next, true
	}
	if p.evening == nil {
		if n := wordsAt(tokens, i, dctx, func(v *Vocab) []string { return v.EveningWords }); n > 0 {
			s := p.span(i, i+n)
			p.evening = &s
			if !p.date.set || p.dateBare {
				p.date, p.dateBare = found{p.ctx.Today, s, true}, false
			}
			return i + n, true
		}
	}
	return 0, false
}

// partFree reports whether no part was set yet: a line sets one part, the
// evening flag or a day part, never both (day-parts D5).
func (p *parser) partFree() bool { return p.evening == nil && !p.dayPart.set }

// thisPart matches "this morning" / "this afternoon" at token i: due today
// (unless a date came first) with that part, only with Context.DayParts.
func (p *parser) thisPart(i int) (int, bool) {
	if !p.ctx.DayParts || !p.partFree() {
		return 0, false
	}
	for _, c := range []struct {
		part string
		pick func(*Vocab) []string
	}{{"morning", func(v *Vocab) []string { return v.MorningWords }}, {"afternoon", func(v *Vocab) []string { return v.AfternoonWords }}} {
		if n := wordsAt(p.tokens, i, p.dctx, c.pick); n > 0 {
			s := p.span(i, i+n)
			p.dayPart = found{c.part, s, true}
			if !p.date.set || p.dateBare {
				p.date, p.dateBare = found{p.ctx.Today, s, true}, false
			}
			return i + n, true
		}
	}
	return 0, false
}

// partAfter reads a part word directly after a date phrase ending at token to
// ("tomorrow morning"), only with Context.DayParts, and returns where reading
// goes on. Evening sets the evening flag.
func (p *parser) partAfter(to int) int {
	if !p.ctx.DayParts || !p.partFree() || to >= len(p.tokens) || p.tokens[to].quoted {
		return to
	}
	best, part := 0, ""
	for _, c := range []struct {
		part string
		pick func(*Vocab) []string
	}{{"morning", func(v *Vocab) []string { return v.PartWords.Morning }}, {"afternoon", func(v *Vocab) []string { return v.PartWords.Afternoon }}, {"evening", func(v *Vocab) []string { return v.PartWords.Evening }}} {
		if n := wordsAt(p.tokens, to, p.dctx, c.pick); n > best {
			best, part = n, c.part
		}
	}
	if best == 0 {
		return to
	}
	s := p.span(to, to+best)
	if part == "evening" {
		p.evening = &s
	} else {
		p.dayPart = found{part, s, true}
	}
	return to + best
}

// phrase matches the longest of a date, a time, a recurrence or a reminder at
// token i, then the someday words; an unrecognised token stays in the title.
func (p *parser) phrase(i int) int {
	tokens, dctx := p.tokens, p.dctx
	var dm *dateMatch
	var tm *timeMatch
	var rm *recMatch
	if !p.date.set || p.dateBare {
		dm = matchDateAt(tokens, i, dctx)
		// After a bare month only a complete date phrase counts.
		if p.date.set && dm != nil && dm.bare {
			dm = nil
		}
	}
	if !p.timeV.set {
		dctx.dottedAt = -1
		if p.date.set && !p.dateBare && i == p.dateEnd {
			dctx.dottedAt = i
		}
		if tm = matchTimeAt(tokens, i, dctx); tm == nil {
			tm = matchByTimeAt(tokens, i, dctx)
		}
		dctx.dottedAt = -1
	}
	// After the first rule only a literal match still counts; a suffixed number
	// above four before a weekday is one too (quick-add-nth-weekday D1, D3).
	if rm = matchRecurrenceAt(tokens, i, dctx); rm != nil && p.rec.set && !rm.literal {
		rm = nil
	}
	if rm == nil {
		if n := ordinalOutOfRangeAt(tokens, i, dctx); n > 0 {
			rm = &recMatch{from: i, to: i + n, literal: true}
		}
	}
	// A rule wins over a date of the same length ("last friday of every month").
	if rm != nil && !rm.literal && dm != nil && dm.to == rm.to {
		dm = nil
	}
	mm := matchReminderAt(tokens, i, dctx)
	end := func(to int, ok bool) int {
		if ok {
			return to
		}
		return 0
	}
	phraseEnd := max(end(rmTo(rm)), end(mmTo(mm)))
	switch {
	case phraseEnd > max(end(dmTo(dm)), end(tmTo(tm))):
		if rm != nil && rm.to == phraseEnd {
			if !rm.literal {
				p.rec = found{rm.rule, p.span(rm.from, rm.to), true}
				p.recStart = rm.start
			}
			return rm.to
		} else if mm != nil {
			p.reminders = append(p.reminders, struct {
				value Reminder
				span  Span
			}{mm.reminder, p.span(mm.from, mm.to)})
			return mm.to
		}
		return i
	case dm != nil && (tm == nil || dm.to >= tm.to):
		p.date, p.dateBare = found{dm.date, p.span(dm.from, dm.to), true}, dm.bare
		p.dateEnd = p.partAfter(dm.to)
		return p.dateEnd
	case tm != nil:
		p.timeV.value, p.timeV.date, p.timeV.minutes, p.timeV.span, p.timeV.set = tm.time, tm.date, tm.minutes, p.span(tm.from, tm.to), true
		return tm.to
	}
	if !p.nowWord.set && p.ctx.Now != "" {
		if n := wordsAt(tokens, i, dctx, func(v *Vocab) []string { return v.NowWords }); n > 0 {
			p.nowWord, p.nowFrom = found{p.ctx.Now, p.span(i, i+n), true}, i
			return i + n
		}
	}
	// A sector or someday phrase stays text on a line with a time, so it is a
	// title word for a now word.
	p.titleEnd = i
	// A sector phrase, like a someday phrase, counts only on a line without a date (time-sectors D8).
	if p.ctx.Sectors && !p.sector.set {
		if n, word := sectorPhraseAt(tokens, i, dctx); n > 0 {
			p.sector = found{sector.Resolve(word, p.ctx.Today, dctx.weekStart), p.span(i, i+n), true}
			return i + n
		}
	}
	n := 0
	if p.someday == nil {
		n = wordsAt(tokens, i, dctx, func(v *Vocab) []string { return v.SomedayWords })
	}
	if n > 0 {
		s := p.span(i, i+n)
		p.someday = &s
		return i + n
	}
	return i + 1
}

// today is the day a line without a date phrase counts from: the first day on
// which its time, with no start phrase, is still ahead of now
// (quick-add-past-time-tomorrow D1), else today. Exactly now is not past. A
// deadline of today names the day, and RollPastTime false keeps it.
func (p *parser) today() string {
	if p.date.set || !p.timeV.set || p.timeV.date != "" || p.recStart != "" || p.ctx.Now == "" ||
		p.deadline.value == p.ctx.Today || (p.ctx.RollPastTime != nil && !*p.ctx.RollPastTime) {
		return p.ctx.Today
	}
	now := minutesOf(p.ctx.Now)
	if now < p.ctx.DayStart {
		now += 1440 // the calendar day after the logical today
	}
	t := minutesOf(p.timeV.value)
	switch {
	case t >= now:
		return p.ctx.Today
	case t+1440 >= now:
		return addDays(p.ctx.Today, 1)
	default:
		return addDays(p.ctx.Today, 2) // between midnight and now, before the day start
	}
}

// due is the due date the line sets: its date, or the recurrence's first
// date, the time's own date or today (see today) when only those were given.
func (p *parser) due() *Due {
	if !p.date.set && !p.timeV.set && !p.rec.set {
		return nil
	}
	d := p.date.value
	if !p.date.set {
		switch {
		case p.rec.set:
			// The rule's first date on or after its start phrase, or today. A date
			// phrase is the first occurrence even off the rule's weekday
			// (quick-add-weekday-recurrence D2, D3).
			from := p.today()
			if p.recStart != "" {
				from = p.recStart
			}
			r, _ := recurrence.Parse(p.rec.value)
			d, _ = r.First(from)
		case p.timeV.date != "":
			d = p.timeV.date
		default:
			d = p.today()
		}
	}
	due := &Due{Date: d}
	if p.timeV.set {
		due.Time = p.timeV.value
	}
	return due
}

// result builds the Result and the title: the line without the recognised
// spans (quoted text always stays).
func (p *parser) result(quotes []Span) Result {
	sectored := p.sector.set && !p.date.set && !p.timeV.set && !p.rec.set
	parked := p.someday != nil && !sectored && !p.date.set && !p.timeV.set && !p.deadline.set && !p.rec.set && !p.start.set
	var remove []Span
	add := func(s Span, ok bool) {
		if ok {
			remove = append(remove, s)
		}
	}
	add(p.date.span, p.date.set)
	add(p.timeV.span, p.timeV.set)
	if p.evening != nil {
		remove = append(remove, *p.evening)
	}
	add(p.dayPart.span, p.dayPart.set)
	if parked {
		remove = append(remove, *p.someday)
	}
	add(p.sector.span, sectored)
	add(p.deadline.span, p.deadline.set)
	add(p.start.span, p.start.set)
	add(p.project.span, p.project.set)
	add(p.rec.span, p.rec.set)
	add(p.priority.span, p.priority.value > 0)
	add(p.estimate.span, p.estimate.value > 0)
	p.resolveAssignee()
	add(p.assignee.span, p.assignee.set)
	due := p.due()
	rule := p.rec.value
	if due != nil && rule != "" {
		// The form a 1.0 client reads when one means the same thing (recurrence-1-0-compatible).
		rule = recurrence.Compatible(rule, due.Date)
	}
	out := Result{Due: due, Deadline: p.deadline.value, StartDate: p.start.value, StartTime: p.startTime, Someday: parked, Sector: map[bool]string{true: p.sector.value}[sectored], Evening: p.evening != nil, DayPart: p.dayPart.value, ProjectID: p.project.value,
		Priority: p.priority.value, EstimateMinutes: p.estimate.value, SpentMinutes: p.spent, Recurrence: rule, Labels: []string{}, Reminders: []Reminder{},
		AssigneeID: p.assignee.value}
	for _, e := range p.energies {
		remove = append(remove, e.span)
		out.Energy = e.value
	}
	for _, l := range p.labels {
		remove = append(remove, l.span)
		out.Labels = append(out.Labels, l.value)
	}
	for _, r := range p.reminders {
		remove = append(remove, r.span)
		out.Reminders = append(out.Reminders, r.value)
	}
	sort.Slice(remove, func(a, b int) bool { return remove[a].Start < remove[b].Start })
	out.Title = stripSpans(p.line, remove, quotes)
	out.Title, out.Links = p.withLinks(out.Title, remove, quotes)
	return out
}

// resolveAssignee sets the assignee from the first `&name` that names a member
// of the target project: the line's #project, else Context.ProjectID. Read after
// the whole line, so `&sam #home` and `#home &sam` agree (quick-add-assignee D3).
func (p *parser) resolveAssignee() {
	target := p.ctx.ProjectID
	if p.project.set {
		target = p.project.value
	}
	for _, c := range p.people {
		if m := matchMember(c.value, target, p.ctx.Members); m != nil {
			p.assignee = found{m.ID, c.span, true}
			return
		}
	}
}

func rmTo(m *recMatch) (int, bool) {
	if m == nil {
		return 0, false
	}
	return m.to, true
}
func mmTo(m *remMatch) (int, bool) {
	if m == nil {
		return 0, false
	}
	return m.to, true
}
func dmTo(m *dateMatch) (int, bool) {
	if m == nil {
		return 0, false
	}
	return m.to, true
}
func tmTo(m *timeMatch) (int, bool) {
	if m == nil {
		return 0, false
	}
	return m.to, true
}

// ParseReminder parses a reminder body without its trigger word ("30 min
// before", "tomorrow at 9"), for `ot add --remind`.
func ParseReminder(phrase string, ctx Context) (Reminder, bool) {
	tokens, _ := tokenize(phrase)
	r, to, ok := parseReminderAt(tokens, 0, newCtx(ctx))
	return r, ok && to == len(tokens)
}
