package httpapi

import (
	"cmp"
	"context"
	"errors"
	"fmt"
	"maps"
	"net/http"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/OpenTodoApp/opentodo/internal/agenttools"
	"github.com/OpenTodoApp/opentodo/internal/ids"
	"github.com/OpenTodoApp/opentodo/internal/notify"
	"github.com/OpenTodoApp/opentodo/internal/partners"
	"github.com/OpenTodoApp/opentodo/internal/recurrence"
)

// Habit partners (OpenSpec change habit-partners): someone a person chose sees
// one of their habits and cheers, or both do it, each for themselves.
// Partnerships and cheers are server state, never ops, and a partner gets a
// computed view (agenttools.SharedHabits), never the habit's rows. A person
// does this in the app: the routes take no token, and a demo closes them.

func (s *Server) registerHabitPartnerRoutes(mux *routes) {
	s.partners = partners.New(s.sync.DB(), s.now)
	person := signedIn.SessionOnly().DemoDenied()
	mux.handle("GET /api/v1/habit-partners", person, s.handleListHabitPartners)
	mux.handle("POST /api/v1/habits/{id}/partners", person, s.handleInviteHabitPartner)
	mux.handle("POST /api/v1/habit-partners/{id}/accept", person, s.handleAcceptHabitPartner)
	mux.handle("DELETE /api/v1/habit-partners/{id}", person, s.handleEndHabitPartner)
	mux.handle("POST /api/v1/habit-partners/{id}/cheers", person, s.handleSendHabitCheer)
	mux.handle("POST /api/v1/habit-partners/{id}/cheers/{cheerId}/thanks", person, s.handleThankHabitCheer)
}

func (s *Server) partnerError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, partners.ErrNotFound):
		writeError(w, http.StatusNotFound, "not_found", "partner not found")
	case errors.Is(err, partners.ErrLimit):
		writeError(w, http.StatusConflict, "limit_reached", "limit reached")
	case errors.Is(err, partners.ErrAlready):
		writeError(w, http.StatusConflict, "already_member", "this person is already a partner of this habit")
	case errors.Is(err, partners.ErrWaved):
		writeError(w, http.StatusConflict, "already_waved", "you already waved today")
	case errors.Is(err, partners.ErrTooMany):
		writeError(w, http.StatusTooManyRequests, "rate_limited", "too many cheers today, try again tomorrow")
	default:
		s.internal(w, err)
	}
}

// ---- reading ----

// partnerPerson is the other side. An open invitation shows its sender only the
// address they typed, whether or not it has an account (D4).
type partnerPerson struct {
	ID            string `json:"id,omitempty"`
	Name          string `json:"name,omitempty"`
	Email         string `json:"email,omitempty"`
	AvatarVersion int64  `json:"avatar_version,omitempty"`
}

// partnerCheer is one message. A sealed note its reader may not open yet has no
// text and says how many kept days are left.
type partnerCheer struct {
	ID        string `json:"id"`
	Kind      string `json:"kind"`
	Mine      bool   `json:"mine"`
	Text      string `json:"text"`
	Open      bool   `json:"open"`
	OpensIn   int    `json:"opens_in"`
	Thanked   bool   `json:"thanked"`
	CreatedAt int64  `json:"created_at"`
	OpenedAt  int64  `json:"opened_at,omitempty"`
}

// habitPartner is one invitation or partnership as the caller sees it.
type habitPartner struct {
	ID   string `json:"id"`
	Mode string `json:"mode"`
	// Status is sent (the caller waits for an answer), received (the caller
	// may answer) or active.
	Status string        `json:"status"`
	Person partnerPerson `json:"person"`
	// HabitID is the caller's own habit, null for one who watches.
	HabitID *string `json:"habit_id"`
	// Invited names the habit of a received invitation, before any of its days.
	Invited *invitedHabit `json:"invited"`
	// Habit is the other person's habit, null when they do none here or there is
	// nothing to show.
	Habit    *agenttools.SharedHabit `json:"habit"`
	Together int                     `json:"days_together"`
	Waved    bool                    `json:"waved_today"`
	Cheers   []partnerCheer          `json:"cheers"`
	Expires  int64                   `json:"expires_at,omitempty"`
}

type invitedHabit struct {
	Title  string `json:"title"`
	Rule   string `json:"rule"`
	Target int    `json:"target,omitempty"`
	Period string `json:"period,omitempty"`
	Color  string `json:"color"`
}

func (s *Server) handleListHabitPartners(w http.ResponseWriter, r *http.Request) {
	s.writeHabitPartners(w, r, http.StatusOK)
}

func (s *Server) writeHabitPartners(w http.ResponseWriter, r *http.Request, status int) {
	out, err := s.habitPartnersOf(r.Context(), userFrom(r.Context()).ID)
	if err != nil {
		s.internal(w, err)
		return
	}
	writeJSON(w, status, map[string]any{"partners": out})
}

// sharedHabits is what a partner may see of userID's habits: nothing from the
// moment the account turns on end-to-end encryption, whatever its rows still say.
func (s *Server) sharedHabits(ctx context.Context, userID string, asks map[string]string) (map[string]*agenttools.SharedHabit, error) {
	if enc, err := s.encryptionEnabled(ctx, userID); err != nil || enc {
		return nil, err
	}
	return s.agentTools.SharedHabits(ctx, userID, asks)
}

// sharedHabitsOf reads every habit the list needs, each person's rows once.
func (s *Server) sharedHabitsOf(ctx context.Context, list []partners.Partnership) (map[string]map[string]*agenttools.SharedHabit, error) {
	asks := map[string]map[string]string{}
	ask := func(user, habit, since string) {
		if user == "" || habit == "" {
			return
		}
		if asks[user] == nil {
			asks[user] = map[string]string{}
		}
		// One habit can have several partners: read from the earliest start.
		if old, ok := asks[user][habit]; !ok || old == "" || (since != "" && since < old) {
			asks[user][habit] = since
		}
	}
	for _, p := range list {
		since := ""
		if p.Mode == partners.Together {
			since = p.Since
		}
		ask(p.OwnerID, p.TaskID, since)
		ask(p.PartnerID, p.PartnerTaskID, since)
	}
	out := map[string]map[string]*agenttools.SharedHabit{}
	for user, habits := range asks {
		got, err := s.sharedHabits(ctx, user, habits)
		if err != nil {
			return nil, err
		}
		out[user] = got
	}
	return out, nil
}

func (s *Server) habitPartnersOf(ctx context.Context, uid string) ([]habitPartner, error) {
	list, err := s.partners.List(ctx, uid)
	if err != nil {
		return nil, err
	}
	habits, err := s.sharedHabitsOf(ctx, list)
	if err != nil {
		return nil, err
	}
	out := []habitPartner{}
	for _, p := range list {
		other := p.Other(uid)
		v := habitPartner{ID: p.ID, Mode: p.Mode, Status: "active", Cheers: []partnerCheer{}}
		if id := p.HabitOf(uid); id != "" {
			v.HabitID = &id
		}
		if !p.Active() {
			v.Status, v.Expires = "sent", p.ExpiresAt
			v.Person.Email = p.Email
			if uid != p.OwnerID {
				h := habits[p.OwnerID][p.TaskID]
				if h == nil {
					continue // nothing left to accept; the invitation expires
				}
				v.Status, v.Invited = "received", &invitedHabit{Title: h.Title, Rule: h.Rule, Target: h.Target, Period: h.Period, Color: h.Color}
				if v.Person, err = s.partnerPerson(ctx, other); err != nil {
					return nil, err
				}
			}
			out = append(out, v)
			continue
		}
		if v.Person, err = s.partnerPerson(ctx, other); err != nil {
			return nil, err
		}
		mine, theirs := habits[uid][p.HabitOf(uid)], habits[other][p.HabitOf(other)]
		v.Habit = theirs
		if mine != nil && theirs != nil {
			for date := range mine.Kept {
				if date >= p.Since && theirs.Kept[date] {
					v.Together++
				}
			}
		}
		if v.Cheers, v.Waved, err = s.partnerCheers(ctx, uid, p, mine, theirs); err != nil {
			return nil, err
		}
		out = append(out, v)
	}
	return out, nil
}

func (s *Server) partnerPerson(ctx context.Context, id string) (partnerPerson, error) {
	p := partnerPerson{ID: id}
	err := s.sync.DB().QueryRowContext(ctx, `SELECT COALESCE(u.name,''), COALESCE(up.avatar_version,0) FROM users u
		LEFT JOIN user_profiles up ON up.user_id = u.id WHERE u.id = ?`, id).Scan(&p.Name, &p.AvatarVersion)
	return p, err
}

// partnerCheers are a partnership's messages for uid; a sealed note whose
// receiver has kept enough days opens here (D6).
func (s *Server) partnerCheers(ctx context.Context, uid string, p partners.Partnership, mine, theirs *agenttools.SharedHabit) ([]partnerCheer, bool, error) {
	list, err := s.partners.Messages(ctx, p.ID)
	if err != nil {
		return nil, false, err
	}
	out, waved := []partnerCheer{}, false
	for _, m := range list {
		fromMe := m.FromID == uid
		receiver := mine
		if fromMe {
			receiver = theirs
		}
		if m.Kind == partners.Wave && fromMe && theirs != nil && m.Day == theirs.Today {
			waved = true
		}
		c := partnerCheer{ID: m.ID, Kind: m.Kind, Mine: fromMe, Text: m.Text, Open: m.Opened, Thanked: m.Thanked, CreatedAt: m.CreatedAt, OpenedAt: m.OpenedAt}
		if !m.Opened {
			if receiver != nil && receiver.KeptDays >= m.OpensAt {
				if c.OpenedAt, err = s.partners.Open(ctx, m.ID); err != nil {
					return nil, false, err
				}
				c.Open = true
			} else if receiver != nil {
				c.OpensIn = m.OpensAt - receiver.KeptDays
			}
		}
		if !c.Open && !fromMe {
			c.Text = ""
		}
		out = append(out, c)
	}
	return out, waved, nil
}

// ---- inviting and answering ----

// ownHabit is the caller's open habit with id as a partner would see it, or an
// answered refusal.
func (s *Server) ownHabit(w http.ResponseWriter, r *http.Request, id string) *agenttools.SharedHabit {
	ctx := r.Context()
	uid := userFrom(ctx).ID
	e, err := s.sync.Get(ctx, uid, "task", id)
	if err != nil {
		s.internal(w, err)
		return nil
	}
	if e == nil || e.Deleted() {
		writeError(w, http.StatusNotFound, "not_found", "habit not found")
		return nil
	}
	if enc, err := s.encryptionEnabled(ctx, uid); err != nil {
		s.internal(w, err)
		return nil
	} else if enc {
		writeError(w, http.StatusConflict, "encryption_enabled", "a habit of an account with end-to-end encryption cannot be shared with a partner")
		return nil
	}
	if pid := e.String("project_id"); pid != "" {
		_, shared, _, err := s.sync.ProjectStatus(ctx, uid, pid)
		if err != nil {
			s.internal(w, err)
			return nil
		}
		if shared {
			writeError(w, http.StatusConflict, "habit_shared", "this habit is in a shared project: its members already see it")
			return nil
		}
	}
	got, err := s.sharedHabits(ctx, uid, map[string]string{id: ""})
	if err != nil {
		s.internal(w, err)
		return nil
	}
	if got[id] == nil {
		writeError(w, http.StatusBadRequest, "not_a_habit", "the task is not an open habit")
	}
	return got[id]
}

func (s *Server) handleInviteHabitPartner(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	me := userFrom(ctx)
	var in struct {
		Email string `json:"email"`
		Mode  string `json:"mode"`
	}
	if err := readJSON(r, &in); err != nil {
		badBody(w, err)
		return
	}
	if in.Mode != partners.Watch && in.Mode != partners.Together {
		writeError(w, http.StatusBadRequest, "invalid_input", "mode: must be watch or together")
		return
	}
	email, ok := inviteAddress(w, in.Email)
	if !ok {
		return
	}
	habit := s.ownHabit(w, r, r.PathValue("id"))
	if habit == nil {
		return
	}
	if strings.EqualFold(email, me.Email) {
		writeError(w, http.StatusBadRequest, "invalid_input", "email: this is your own address")
		return
	}
	if !s.allowMemberAdd(w, me.ID) {
		return
	}
	invitee, err := s.lookupInvitee(ctx, email)
	if err != nil {
		s.internal(w, err)
		return
	}
	inviteeID := ""
	if invitee != nil {
		inviteeID = invitee.ID
	}
	p, created, err := s.partners.Invite(ctx, me.ID, r.PathValue("id"), inviteeID, email, in.Mode)
	if err != nil {
		s.partnerError(w, err)
		return
	}
	if created && inviteeID != "" {
		s.tellPartner(ctx, notify.HabitPartnerEvent{Kind: notify.KindHabitInvitation, RecipientID: inviteeID, PartnershipID: p.ID,
			ActorID: me.ID, ActorName: me.Name, HabitTitle: habit.Title, Mode: in.Mode})
	}
	writeJSON(w, http.StatusAccepted, map[string]any{"pending": true})
}

// tellPartner stores a notification and wakes the recipient's devices.
func (s *Server) tellPartner(ctx context.Context, e notify.HabitPartnerEvent) {
	e.At = s.now().UnixMilli()
	if s.inbox != nil {
		s.inbox.HabitPartner(ctx, e)
	}
	s.sync.NotifyMembership([]string{e.RecipientID})
}

func (s *Server) handleAcceptHabitPartner(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	me := userFrom(ctx)
	var in struct {
		HabitID string `json:"habit_id"`
	}
	if err := readJSON(r, &in); err != nil {
		badBody(w, err)
		return
	}
	p, err := s.partners.Get(ctx, me.ID, r.PathValue("id"))
	if err == nil && (p.Active() || p.PartnerID != me.ID) {
		err = partners.ErrNotFound
	}
	if err != nil {
		s.partnerError(w, err)
		return
	}
	today := s.seriesToday(ctx, me.ID)
	habitID := ""
	if p.Mode == partners.Together {
		if habitID = in.HabitID; habitID != "" {
			if s.ownHabit(w, r, habitID) == nil {
				return
			}
		} else if habitID = s.copyPartnerHabit(w, ctx, p, me.ID, today); habitID == "" {
			return
		}
	}
	if err := s.partners.Accept(ctx, me.ID, p.ID, habitID, today); err != nil {
		s.partnerError(w, err)
		return
	}
	if s.inbox != nil {
		if err := s.inbox.MarkHabitInvitationRead(ctx, me.ID, p.ID); err != nil {
			s.log.Warn("mark habit invitation read", "err", err)
		}
	}
	s.sync.NotifyMembership([]string{p.OwnerID, me.ID})
	s.writeHabitPartners(w, r, http.StatusOK)
}

// copyPartnerHabit creates the caller's own copy of the inviter's habit through
// the op log (D3) and returns its id, or "" after answering a refusal. The id is
// derived from the invitation, so accepting twice at once makes one habit.
func (s *Server) copyPartnerHabit(w http.ResponseWriter, ctx context.Context, p partners.Partnership, uid, today string) string {
	if enc, err := s.encryptionEnabled(ctx, uid); err != nil {
		s.internal(w, err)
		return ""
	} else if enc {
		writeError(w, http.StatusConflict, "encryption_enabled", "a habit of an account with end-to-end encryption cannot be shared with a partner")
		return ""
	}
	got, err := s.sharedHabits(ctx, p.OwnerID, map[string]string{p.TaskID: ""})
	if err != nil {
		s.internal(w, err)
		return ""
	}
	src := got[p.TaskID]
	if src == nil {
		writeError(w, http.StatusGone, "invitation_stale", "this habit is no longer shared")
		return ""
	}
	rule, err := recurrence.Parse(src.Rule)
	if err != nil {
		s.internal(w, err)
		return ""
	}
	first, err := rule.First(today)
	if err != nil {
		s.internal(w, err)
		return ""
	}
	now := s.now().UnixMilli()
	body := maps.Clone(src.Copy)
	body["habit"], body["due"] = mustJSON(true), mustJSON(map[string]string{"date": first})
	body["priority"], body["created_at"], body["position"] = mustJSON(4), mustJSON(now), mustJSON(now)
	id := ids.NameID("habit-partner", p.ID+":"+uid)
	if _, ok := s.applyREST(w, ctx, uid, fieldOps("task", id, body, s.opTS()), "", collectionRefusals); !ok {
		return ""
	}
	return id
}

func (s *Server) handleEndHabitPartner(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	uid := userFrom(ctx).ID
	p, err := s.partners.Get(ctx, uid, r.PathValue("id"))
	if err == nil {
		err = s.partners.End(ctx, uid, p)
	}
	if err != nil {
		s.partnerError(w, err)
		return
	}
	people := []string{uid}
	if other := p.Other(uid); other != "" && (p.Active() || uid == p.OwnerID) {
		people = append(people, other)
	}
	if s.inbox != nil {
		if err := s.inbox.ForgetHabitPartnership(ctx, people, p.ID); err != nil {
			s.log.Warn("forget habit partner notifications", "err", err)
		}
	}
	s.sync.NotifyMembership(people)
	s.writeHabitPartners(w, r, http.StatusOK)
}

// ---- cheering ----

// cheerText is a message's one line: trimmed, 1 to MaxText characters, no
// control characters (a line break, a direction override's kin).
func cheerText(text string) (string, error) {
	text = strings.TrimSpace(text)
	if n := utf8.RuneCountInString(text); n == 0 || n > partners.MaxText || !utf8.ValidString(text) {
		return "", fmt.Errorf("text: must be 1 to %d characters", partners.MaxText)
	}
	for _, c := range text {
		if unicode.IsControl(c) || (c >= 0x202A && c <= 0x202E) || (c >= 0x2066 && c <= 0x2069) {
			return "", errors.New("text: must be one line of plain text")
		}
	}
	return text, nil
}

func (s *Server) handleSendHabitCheer(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	me := userFrom(ctx)
	var in struct {
		Kind  string `json:"kind"`
		Text  string `json:"text"`
		After int    `json:"after_days"`
	}
	if err := readJSON(r, &in); err != nil {
		badBody(w, err)
		return
	}
	in.Kind = cmp.Or(in.Kind, partners.Cheer)
	switch in.Kind {
	case partners.Wave:
		in.Text = ""
	case partners.Cheer, partners.Sealed:
		text, err := cheerText(in.Text)
		if err != nil {
			writeError(w, http.StatusBadRequest, "invalid_input", err.Error())
			return
		}
		in.Text = text
	default:
		writeError(w, http.StatusBadRequest, "invalid_input", "kind: must be cheer, wave or sealed")
		return
	}
	if in.Kind == partners.Sealed && (in.After < 1 || in.After > partners.MaxSealedAfter) {
		writeError(w, http.StatusBadRequest, "invalid_input", fmt.Sprintf("after_days: must be 1 to %d", partners.MaxSealedAfter))
		return
	}
	p, err := s.partners.Get(ctx, me.ID, r.PathValue("id"))
	if err == nil && !p.Active() {
		err = partners.ErrNotFound
	}
	if err != nil {
		s.partnerError(w, err)
		return
	}
	other := p.Other(me.ID)
	habitID := p.HabitOf(other)
	var habit *agenttools.SharedHabit
	if habitID != "" {
		got, err := s.sharedHabits(ctx, other, map[string]string{habitID: ""})
		if err != nil {
			s.internal(w, err)
			return
		}
		habit = got[habitID]
	}
	if habit == nil {
		writeError(w, http.StatusConflict, "nothing_to_do", "there is no habit of theirs to cheer for")
		return
	}
	if in.Kind == partners.Wave && habit.State != "pending" && habit.State != "partial" {
		writeError(w, http.StatusConflict, "nothing_to_do", "nothing is left to do today")
		return
	}
	opensAt := 0
	if in.Kind == partners.Sealed {
		opensAt = habit.KeptDays + in.After
	}
	if _, err := s.partners.Send(ctx, p.ID, me.ID, in.Kind, in.Text, habit.Today, opensAt); err != nil {
		s.partnerError(w, err)
		return
	}
	e := notify.HabitPartnerEvent{Kind: notify.KindHabitCheer, RecipientID: other, PartnershipID: p.ID, ActorID: me.ID, ActorName: me.Name,
		HabitID: habitID, HabitTitle: habit.Title, Cheer: in.Kind}
	if in.Kind == partners.Cheer {
		e.Text = in.Text
	}
	s.tellPartner(ctx, e)
	s.writeHabitPartners(w, r, http.StatusCreated)
}

func (s *Server) handleThankHabitCheer(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	me := userFrom(ctx)
	p, err := s.partners.Get(ctx, me.ID, r.PathValue("id"))
	if err != nil {
		s.partnerError(w, err)
		return
	}
	first, err := s.partners.Thank(ctx, me.ID, p.ID, r.PathValue("cheerId"))
	if err != nil {
		s.partnerError(w, err)
		return
	}
	if first {
		other := p.Other(me.ID)
		title, mine := "", p.HabitOf(me.ID)
		if got, err := s.sharedHabits(ctx, me.ID, map[string]string{mine: ""}); err == nil && got[mine] != nil {
			title = got[mine].Title
		}
		s.tellPartner(ctx, notify.HabitPartnerEvent{Kind: notify.KindHabitThanks, RecipientID: other, PartnershipID: p.ID,
			ActorID: me.ID, ActorName: me.Name, HabitID: p.HabitOf(other), HabitTitle: title})
	}
	s.writeHabitPartners(w, r, http.StatusOK)
}
