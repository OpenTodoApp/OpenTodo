// Package account reads what a quick-add line needs from an account: its
// languages, date order, week start, switches, projects and labels, and the time
// zone its devices last reported. POST /api/v1/quick-add/parse and email to task
// (OpenSpec change capture-everywhere, design D6) both read lines through it, so
// a line means the same on every way in.
package account

import (
	"context"
	"encoding/json"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/digest"
	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	"github.com/OpenTodoApp/opentodo/internal/mail"
	"github.com/OpenTodoApp/opentodo/internal/quickadd"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Data is the parse context of one account.
type Data struct {
	Ctx    quickadd.Context
	Labels map[string]string // lower-cased name → id
	Names  map[string]string // project id → name
	Lang   string
	Loc    *time.Location
	// TimeFormat is the Time format preference ("12h", "24h", "system" or "").
	TimeFormat string
}

// Load reads the account's parse context. acceptLanguage is a request's
// Accept-Language, "" when there is no request (email).
func Load(ctx context.Context, sync *opsync.Service, digests *digest.Store, uid, acceptLanguage string) (Data, error) {
	idOf := opsync.StringOf
	a := Data{Labels: map[string]string{}, Names: map[string]string{}, Loc: time.UTC}
	prefs, err := sync.Get(ctx, uid, "user_prefs", "me")
	if err != nil {
		return a, err
	}
	var langs []string
	if l := idOf(prefs["language"]); l != "" && l != "system" {
		langs = append(langs, l)
	}
	langs = append(langs, mail.AcceptLanguage(acceptLanguage)...)
	a.Ctx.Languages = quickadd.ActiveLanguages(langs)
	a.Lang = a.Ctx.Languages[0]
	a.TimeFormat = idOf(prefs["time_format"])
	switch idOf(prefs["date_format"]) {
	case "day-month", "day-month-dots":
		a.Ctx.DayMonthOrder = "DM"
	case "month-day":
		a.Ctx.DayMonthOrder = "MD"
	}
	// The Day parts preference is the default of the request's day_parts.
	a.Ctx.DayParts = idOf(prefs["day_parts"]) == "on"
	// The Energy levels preference turns the `~deep` tokens on (task-energy D3).
	a.Ctx.Energy = idOf(prefs["energy"]) == "on"
	// And the person's name for the level below Low (own-energy-level D3); one the
	// server cannot read (end-to-end encryption) matches nothing, `~minimal` does.
	if own := idOf(prefs["energy_own"]); !e2ee.IsCiphertext(own) {
		a.Ctx.EnergyOwn = own
	}
	// The Time sectors switch turns the sector phrases on (time-sectors D8).
	a.Ctx.Sectors = idOf(prefs["time_sectors"]) == "on"
	if ws, ok := map[string]int{"mon": 1, "sun": 0, "sat": 6}[idOf(prefs["week_start"])]; ok {
		a.Ctx.WeekStart = &ws
	}
	// The zone the account's devices last reported: the email digest keeps one.
	if st, err := digests.Get(ctx, uid); err == nil && st.TimeZone != "" {
		if l, err := time.LoadLocation(st.TimeZone); err == nil {
			a.Loc = l
		}
	}
	projects, err := sync.List(ctx, uid, "project", false)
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
		a.Ctx.Projects = append(a.Ctx.Projects, quickadd.Project{ID: idOf(p["id"]), Name: name, Archived: archived, ParentID: idOf(p["parent_id"])})
		a.Names[idOf(p["id"])] = name
	}
	labels, err := sync.List(ctx, uid, "label", false)
	if err != nil {
		return a, err
	}
	for _, l := range labels {
		if name := idOf(l["name"]); name != "" && !e2ee.IsCiphertext(name) {
			a.Labels[strings.ToLower(name)] = idOf(l["id"])
			// A spoken "label urgent" names one of them (quick-add-spoken-tokens).
			a.Ctx.Labels = append(a.Ctx.Labels, quickadd.Label{Name: name})
		}
	}
	return a, nil
}
