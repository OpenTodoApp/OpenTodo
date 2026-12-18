package httpapi

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"regexp"
	"strings"
	"time"
	"unicode/utf16"
	"unicode/utf8"

	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	"github.com/OpenTodoApp/opentodo/internal/mail"
	"github.com/OpenTodoApp/opentodo/internal/origin"
	"github.com/OpenTodoApp/opentodo/internal/quickadd"
	"github.com/OpenTodoApp/opentodo/internal/sector"
	"github.com/OpenTodoApp/opentodo/internal/templatelib"
)

// Quick-add parse (OpenSpec change extension-v2, design D1): one read route that
// runs the app's quick-add grammar (the Go port pinned by the shared vectors)
// with the account's languages, date order, week start, projects and labels, so
// a client without the web parser (the browser extension) previews and saves a
// line like the app does. It writes nothing, so every token scope may call it.

const (
	// parseMaxLine is the longest line the route reads, in characters.
	parseMaxLine = 2000
	// parsesPerMinute is the per-account limit (design D1).
	parsesPerMinute = 60
	parsePath       = "/api/v1/quick-add/parse"
)

func (s *Server) registerQuickAddRoutes(mux *routes) {
	s.parseLimiter = s.limit("quickadd.parse", parsesPerMinute, time.Minute)
	mux.handle("POST "+parsePath, signedIn, s.handleQuickAddParse)
}

type parseRequest struct {
	Line  *string `json:"line"`
	URL   string  `json:"url"`
	Today string  `json:"today"`
	Now   string  `json:"now"`
	// DayParts turns the part phrases ("tomorrow morning", OpenSpec change
	// day-parts D5) on or off; absent, the account's Day parts preference
	// decides (quick-add-day-parts-default).
	DayParts *bool `json:"day_parts"`
}

// parseLabel is a label the line names: id is absent when no label has that name.
type parseLabel struct {
	ID   string `json:"id,omitempty"`
	Name string `json:"name"`
}

// parseReminder is a reminder as POST /api/v1/reminders takes it once the task
// exists: relative to the due, or an absolute floating date and time the client
// turns into a moment in its own zone (as `ot add --natural` does).
type parseReminder struct {
	Kind          string `json:"kind"` // relative | absolute
	OffsetMinutes *int   `json:"offset_minutes,omitempty"`
	Date          string `json:"date,omitempty"`
	Time          string `json:"time,omitempty"`
}

// parseChip is one preview chip: its kind, its text in the account's language and
// the part of the line it comes from, in UTF-16 code units like a browser's string.
type parseChip struct {
	Kind  string `json:"kind"`
	Text  string `json:"text"`
	Start int    `json:"start"`
	End   int    `json:"end"`
}

type parseResponse struct {
	Title     string         `json:"title"`
	Fields    map[string]any `json:"fields"`
	Chips     []parseChip    `json:"chips"`
	Unmatched []string       `json:"unmatched"`
	Origin    *origin.Origin `json:"origin"`
}

var (
	dateRe = regexp.MustCompile(`^\d{4}-\d{2}-\d{2}$`)
	timeRe = regexp.MustCompile(`^([01]\d|2[0-3]):[0-5]\d$`)
)

func (s *Server) handleQuickAddParse(w http.ResponseWriter, r *http.Request) {
	u := userFrom(r.Context())
	var in parseRequest
	if err := readJSON(r, &in); err != nil || in.Line == nil {
		writeError(w, http.StatusBadRequest, "invalid_input", "the body must be an object with a line")
		return
	}
	if utf8.RuneCountInString(*in.Line) > parseMaxLine {
		writeError(w, http.StatusBadRequest, "invalid_input", fmt.Sprintf("line: at most %d characters", parseMaxLine))
		return
	}
	if in.Today != "" && !dateRe.MatchString(in.Today) {
		writeError(w, http.StatusBadRequest, "invalid_input", "today: must be a date YYYY-MM-DD")
		return
	}
	if in.Now != "" && !timeRe.MatchString(in.Now) {
		writeError(w, http.StatusBadRequest, "invalid_input", "now: must be a time HH:MM")
		return
	}
	if !s.parseLimiter.allow(u.ID) {
		refuseLimited(w, s.parseLimiter, u.ID, "too many parse requests, try again in a minute")
		return
	}
	acct, err := s.parseAccount(r.Context(), u.ID, r.Header.Get("Accept-Language"))
	if err != nil {
		s.internal(w, err)
		return
	}
	today, now := in.Today, in.Now
	if today == "" || now == "" {
		t := s.now().In(acct.loc)
		if today == "" {
			today = t.Format(time.DateOnly)
		}
		if now == "" {
			now = t.Format("15:04")
		}
	}
	if in.DayParts != nil {
		acct.ctx.DayParts = *in.DayParts
	}
	out := parseLine(*in.Line, acct, today, now)
	if strings.TrimSpace(in.URL) != "" {
		if o, err := origin.FromURL(in.URL, ""); err == nil {
			out.Origin = &o
		}
	}
	writeJSON(w, http.StatusOK, out)
}

// parseAccount is what a parse needs from the account: languages, date order,
// week start, projects and labels, the language chips are written in, and the
// zone `today` and `now` default to.
type parseAccountData struct {
	ctx    quickadd.Context
	labels map[string]string // folded name → id
	names  map[string]string // project id → name
	lang   string
	loc    *time.Location
	// The Time format preference: a due chip's time on that clock ("9:00 PM" or
	// "21:00"; "system" follows the language, as in the server's other texts).
	timeFormat string
}

func (s *Server) parseAccount(ctx context.Context, uid, acceptLanguage string) (parseAccountData, error) {
	a := parseAccountData{labels: map[string]string{}, names: map[string]string{}, loc: time.UTC}
	prefs, err := s.sync.Get(ctx, uid, "user_prefs", "me")
	if err != nil {
		return a, err
	}
	var langs []string
	if l := idOf(prefs["language"]); l != "" && l != "system" {
		langs = append(langs, l)
	}
	langs = append(langs, mail.AcceptLanguage(acceptLanguage)...)
	a.ctx.Languages = quickadd.ActiveLanguages(langs)
	a.lang = a.ctx.Languages[0]
	a.timeFormat = idOf(prefs["time_format"])
	switch idOf(prefs["date_format"]) {
	case "day-month":
		a.ctx.DayMonthOrder = "DM"
	case "month-day":
		a.ctx.DayMonthOrder = "MD"
	}
	// The Day parts preference is the default of the request's day_parts.
	a.ctx.DayParts = idOf(prefs["day_parts"]) == "on"
	// The Energy levels preference turns the `~deep` tokens on (task-energy D3).
	a.ctx.Energy = idOf(prefs["energy"]) == "on"
	// The Time sectors switch turns the sector phrases on (time-sectors D8).
	a.ctx.Sectors = idOf(prefs["time_sectors"]) == "on"
	if ws, ok := map[string]int{"mon": 1, "sun": 0, "sat": 6}[idOf(prefs["week_start"])]; ok {
		a.ctx.WeekStart = &ws
	}
	// The zone the account's devices last reported: the email digest keeps one.
	if st, err := s.digestStore().Get(ctx, uid); err == nil && st.TimeZone != "" {
		if l, err := time.LoadLocation(st.TimeZone); err == nil {
			a.loc = l
		}
	}
	projects, err := s.sync.List(ctx, uid, "project", false)
	if err != nil {
		return a, err
	}
	for _, p := range projects {
		name := idOf(p["name"])
		if name == "" || e2ee.IsCiphertext(name) {
			continue // an encrypted name cannot be matched on the server
		}
		var archived bool
		_ = json.Unmarshal(p["archived"], &archived)
		a.ctx.Projects = append(a.ctx.Projects, quickadd.Project{ID: idOf(p["id"]), Name: name, Archived: archived, ParentID: idOf(p["parent_id"])})
		a.names[idOf(p["id"])] = name
	}
	labels, err := s.sync.List(ctx, uid, "label", false)
	if err != nil {
		return a, err
	}
	for _, l := range labels {
		if name := idOf(l["name"]); name != "" && !e2ee.IsCiphertext(name) {
			a.labels[strings.ToLower(name)] = idOf(l["id"])
		}
	}
	return a, nil
}

// parseLine is the route's answer for one line in a known context: the handler
// and the shared-vector test both go through it.
func parseLine(line string, a parseAccountData, today, now string) parseResponse {
	ctx := a.ctx
	ctx.Today, ctx.Now = today, now
	// The route reports links as quick add reads them (quick-add-links D4).
	ctx.Links = true
	a.ctx = ctx // the chips name a sector relative to this day
	r, marks := quickadd.ParseMarked(line, ctx)
	fields := map[string]any{}
	if r.Due != nil {
		d := map[string]string{"date": r.Due.Date}
		if r.Due.Time != "" {
			d["time"] = r.Due.Time
		}
		fields["due"] = d
	}
	if r.Deadline != "" {
		fields["deadline"] = r.Deadline
	}
	if r.Someday {
		fields["start"] = "someday"
	}
	if r.StartDate != "" {
		fields["start"] = r.StartDate
		if r.StartTime != "" {
			fields["start_time"] = r.StartTime
		}
	}
	if r.Sector != "" {
		fields["sector"] = r.Sector
	}
	if r.Evening {
		fields["evening"] = true
	}
	if r.DayPart != "" {
		fields["day_part"] = r.DayPart
	}
	if r.ProjectID != "" {
		fields["project_id"] = r.ProjectID
	}
	if r.Energy != "" {
		fields["energy"] = r.Energy
	}
	if len(r.Labels) > 0 {
		ls := make([]parseLabel, 0, len(r.Labels))
		for _, name := range r.Labels {
			ls = append(ls, parseLabel{ID: a.labels[strings.ToLower(name)], Name: name})
		}
		fields["labels"] = ls
	}
	if r.Priority > 0 {
		fields["priority"] = r.Priority
	}
	if r.EstimateMinutes > 0 {
		fields["estimate_minutes"] = r.EstimateMinutes
	}
	if r.SpentMinutes > 0 {
		fields["spent_minutes"] = r.SpentMinutes
	}
	if r.Recurrence != "" {
		fields["recurrence"] = r.Recurrence
	}
	if len(r.Reminders) > 0 {
		dueDate, dueTime := "", ""
		if r.Due != nil {
			dueDate, dueTime = r.Due.Date, r.Due.Time
		}
		rs := make([]parseReminder, 0, len(r.Reminders))
		for _, rem := range r.Reminders {
			res := quickadd.Resolve(rem, dueDate, dueTime, today, now)
			if res.Relative {
				off := res.OffsetMinutes
				rs = append(rs, parseReminder{Kind: "relative", OffsetMinutes: &off})
			} else {
				rs = append(rs, parseReminder{Kind: "absolute", Date: res.Date, Time: res.Time})
			}
		}
		fields["reminders"] = rs
	}
	if len(r.Links) > 0 {
		fields["links"] = r.Links
	}
	return parseResponse{Title: r.Title, Fields: fields, Chips: chipsOf(line, r, marks, a), Unmatched: unmatchedOf(r.Title), Origin: nil}
}

// unmatchedOf lists the #name tokens left in the title: projects the line names
// that do not exist (a quoted #name is literal and stays out).
func unmatchedOf(title string) []string {
	out := []string{}
	for w := range strings.FieldsSeq(title) {
		if len(w) > 1 && w[0] == '#' {
			out = append(out, w)
		}
	}
	return out
}

// chipsOf turns the marks into chips in the account's language. The date and its
// time make one chip, so do the estimate and the time already spent.
func chipsOf(line string, r quickadd.Result, marks []quickadd.Mark, a parseAccountData) []parseChip {
	w := parseWordsFor(a.lang)
	chips := []parseChip{}
	labels, energies := 0, 0
	for _, m := range marks {
		c := parseChip{Kind: m.Kind, Start: utf16Index(line, m.Span.Start), End: utf16Index(line, m.Span.End)}
		switch m.Kind {
		case "date":
			if r.Due == nil {
				continue
			}
			c.Kind, c.Text = "due", dueText(r.Due, a.lang, a.timeFormat)
		case "time":
			if r.Due == nil || hasKind(marks, "date") {
				continue // the date chip already shows the time
			}
			c.Kind, c.Text = "due", dueText(r.Due, a.lang, a.timeFormat)
		case "deadline":
			c.Text = w.deadline + " " + mail.FormatDay(r.Deadline, a.lang)
		case "start":
			c.Text = fmt.Sprintf(w.starts, dueText(&quickadd.Due{Date: r.StartDate, Time: r.StartTime}, a.lang, a.timeFormat))
		case "evening":
			c.Text = w.evening
		case "daypart":
			c.Text = w.morning
			if r.DayPart == "afternoon" {
				c.Text = w.afternoon
			}
		case "someday":
			c.Text = w.someday
		case "sector":
			ws := 1
			if a.ctx.WeekStart != nil {
				ws = *a.ctx.WeekStart
			}
			c.Text = r.Sector
			if name := w.sectors[sector.Relative(r.Sector, a.ctx.Today, ws)]; name != "" {
				c.Text = name
			}
		case "energy":
			// Every energy token is a mark; one chip, on the last one, names the value.
			if energies++; energies < countKind(marks, "energy") {
				continue
			}
			c.Text = w.energy[r.Energy]
		case "project":
			c.Text = a.names[r.ProjectID]
		case "label":
			if labels >= len(r.Labels) {
				continue
			}
			c.Text = "@" + r.Labels[labels]
			labels++
		case "priority":
			c.Text = fmt.Sprintf("P%d", r.Priority)
		case "estimate":
			c.Text = minutesText(r.EstimateMinutes)
			if r.SpentMinutes > 0 {
				c.Text = minutesText(r.SpentMinutes) + " / " + c.Text
			}
		case "recurrence", "reminder":
			c.Text = m.Span.Text // the user's own words, already in their language
		case "link":
			c.Text = quickadd.LinkHost(m.Span.Text)
		default:
			continue
		}
		chips = append(chips, c)
	}
	for _, name := range unmatchedOf(r.Title) {
		if i := strings.Index(line, name); i >= 0 {
			chips = append(chips, parseChip{Kind: "unmatched", Text: fmt.Sprintf(w.noProject, name), Start: utf16Index(line, i), End: utf16Index(line, i+len(name))})
		}
	}
	return chips
}

func hasKind(marks []quickadd.Mark, kind string) bool { return countKind(marks, kind) > 0 }

func countKind(marks []quickadd.Mark, kind string) int {
	n := 0
	for _, m := range marks {
		if m.Kind == kind {
			n++
		}
	}
	return n
}

func dueText(d *quickadd.Due, lang, timeFormat string) string {
	if d.Time == "" {
		return mail.FormatDay(d.Date, lang)
	}
	return mail.FormatDay(d.Date, lang) + " " + templatelib.FormatTime(d.Time, templatelib.Hour12(timeFormat, lang))
}

func minutesText(m int) string {
	switch {
	case m < 60:
		return fmt.Sprintf("%dm", m)
	case m%60 == 0:
		return fmt.Sprintf("%dh", m/60)
	default:
		return fmt.Sprintf("%dh %dm", m/60, m%60)
	}
}

// utf16Index converts a byte offset of s into a UTF-16 index, the unit a
// browser's string positions use.
func utf16Index(s string, byteOffset int) int {
	if byteOffset > len(s) {
		byteOffset = len(s)
	}
	n := 0
	for _, r := range s[:byteOffset] {
		n += len(utf16.Encode([]rune{r}))
	}
	return n
}

// parseWords are the chip words the server writes, in the six shipped languages.
// The energy chips (task-energy) are the web catalog's "Deep energy" lines, the
// sector chips (time-sectors) its "This week" names.
type parseWords struct {
	deadline, evening, someday, noProject, morning, afternoon string
	energy                                                    map[string]string
	// sectors are the time sector names by word (time-sectors D8), as the web catalog has them.
	sectors map[string]string
	// starts is the start chip, "Starts %s" (quick-add-start), the web catalog's "Starts {date}".
	starts string
}

var parseWordTable = map[string]parseWords{
	"en": {"Deadline", "This evening", "Someday", "No project named %s", "Morning", "Afternoon", map[string]string{"deep": "Deep energy", "medium": "Medium energy", "low": "Low energy"}, map[string]string{"this-week": "This week", "next-week": "Next week", "this-month": "This month", "next-month": "Next month", "this-quarter": "This quarter", "next-quarter": "Next quarter"}, "Starts %s"},
	"de": {"Frist", "Heute Abend", "Irgendwann", "Kein Projekt heißt %s", "Vormittag", "Nachmittag", map[string]string{"deep": "Energie: tief", "medium": "Energie: mittel", "low": "Energie: niedrig"}, map[string]string{"this-week": "Diese Woche", "next-week": "Nächste Woche", "this-month": "Diesen Monat", "next-month": "Nächsten Monat", "this-quarter": "Dieses Quartal", "next-quarter": "Nächstes Quartal"}, "Beginnt am %s"},
	"fr": {"Échéance", "Ce soir", "Un jour", "Aucun projet ne s’appelle %s", "Matin", "Après-midi", map[string]string{"deep": "Énergie profonde", "medium": "Énergie moyenne", "low": "Énergie faible"}, map[string]string{"this-week": "Cette semaine", "next-week": "Semaine prochaine", "this-month": "Ce mois-ci", "next-month": "Mois prochain", "this-quarter": "Ce trimestre", "next-quarter": "Trimestre prochain"}, "Commence le %s"},
	"es": {"Fecha límite", "Esta tarde", "Algún día", "Ningún proyecto se llama %s", "Mañana", "Tarde", map[string]string{"deep": "Energía profunda", "medium": "Energía media", "low": "Energía baja"}, map[string]string{"this-week": "Esta semana", "next-week": "La próxima semana", "this-month": "Este mes", "next-month": "El próximo mes", "this-quarter": "Este trimestre", "next-quarter": "El próximo trimestre"}, "Empieza el %s"},
	"it": {"Scadenza", "Stasera", "Un giorno", "Nessun progetto si chiama %s", "Mattina", "Pomeriggio", map[string]string{"deep": "Energia profonda", "medium": "Energia media", "low": "Energia bassa"}, map[string]string{"this-week": "Questa settimana", "next-week": "Prossima settimana", "this-month": "Questo mese", "next-month": "Prossimo mese", "this-quarter": "Questo trimestre", "next-quarter": "Prossimo trimestre"}, "Inizia il %s"},
	"pt": {"Prazo", "Esta noite", "Um dia", "Nenhum projeto se chama %s", "Manhã", "Tarde", map[string]string{"deep": "Energia profunda", "medium": "Energia média", "low": "Energia baixa"}, map[string]string{"this-week": "Esta semana", "next-week": "Próxima semana", "this-month": "Este mês", "next-month": "Próximo mês", "this-quarter": "Este trimestre", "next-quarter": "Próximo trimestre"}, "Começa em %s"},
}

func parseWordsFor(lang string) parseWords {
	if w, ok := parseWordTable[lang]; ok {
		return w
	}
	return parseWordTable["en"]
}

// isReadOnlyPost reports the POST routes that change nothing, so read tokens may
// call them (isWriteRequest).
func isReadOnlyPost(r *http.Request) bool {
	return r.Method == http.MethodPost && (r.URL.Path == parsePath || r.URL.Path == "/api/v1/tasks/query")
}
