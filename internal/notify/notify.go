// Package notify carries server-side events meant for people (OpenSpec change
// `task-assignment`, design D4). The sync engine emits an event after the batch
// that caused it has committed and hands it to every registered Sink; a sink can
// therefore never block, fail or roll back a sync. This change ships one sink,
// InApp, which stores notifications for GET /api/v1/notifications. Later changes
// (`reminders` for web push, `webhooks`) register further sinks without touching
// the sync engine. No sink here contacts an external service.
package notify

import "context"

// Kinds of notification.
const (
	// KindAssigned: a task was assigned to the recipient by someone else.
	KindAssigned = "assigned"
)

// Assigned is emitted when an assignment to someone other than its author wins
// on the server. Names are resolved at emission time so a sink needs no access to
// the op log; ProjectID and ProjectName are empty for a task in the Inbox.
type Assigned struct {
	AssigneeID  string `json:"assigneeId"`
	ActorID     string `json:"actorId"`
	ActorName   string `json:"actorName"`
	TaskID      string `json:"taskId"`
	TaskTitle   string `json:"taskTitle"`
	ProjectID   string `json:"projectId,omitempty"`
	ProjectName string `json:"projectName,omitempty"`
	At          int64  `json:"at"` // Unix ms, server time of the batch
	// Turn: the assignment passed the turn of a rotating recurring task, in the
	// batch that completed it (chore-rotation D5): "It's your turn".
	Turn bool `json:"turn,omitempty"`
}

// Sink receives events. Implementations must be quick (insert a row, enqueue a
// job) and handle their own errors: there is nothing a caller could do with one.
type Sink interface {
	Assigned(ctx context.Context, e Assigned)
}

// Multi fans an event out to several sinks in order. The zero value (and nil
// entries) are no-ops, so emitting with no sink registered is always safe.
type Multi []Sink

// Assigned implements Sink.
func (m Multi) Assigned(ctx context.Context, e Assigned) {
	fan(m, func(s Sink) { s.Assigned(ctx, e) })
}

// fan calls f for every sink of m that implements T (a nil sink implements
// nothing), in order.
func fan[T any](m Multi, f func(T)) {
	for _, s := range m {
		if t, ok := s.(T); ok {
			f(t)
		}
	}
}

// Nop discards every event.
type Nop struct{}

// Assigned implements Sink.
func (Nop) Assigned(context.Context, Assigned) {}

// KindMentioned: the recipient was @mentioned in a comment by someone else
// (OpenSpec change `comments-and-activity`).
const KindMentioned = "mentioned"

// Mentioned is emitted once per account newly listed in a comment's mentions or
// a task's note_mentions, after the batch that added it committed. Only current members of the task's
// shared project are ever mentioned (the sync engine filters the list at
// receipt). Excerpt is the start of the comment body on one line.
type Mentioned struct {
	RecipientID string `json:"recipientId"`
	ActorID     string `json:"actorId"`
	ActorName   string `json:"actorName"`
	CommentID   string `json:"commentId"`
	TaskID      string `json:"taskId"`
	TaskTitle   string `json:"taskTitle"`
	ProjectID   string `json:"projectId,omitempty"`
	ProjectName string `json:"projectName,omitempty"`
	Excerpt     string `json:"excerpt"`
	At          int64  `json:"at"` // Unix ms, server time of the batch
	// Source is "note" for a mention in a task's notes (editor-everywhere D7, no
	// CommentID); empty for a comment.
	Source string `json:"source,omitempty"`
	// GroupID and GroupName name the workspace group through which the
	// recipient was mentioned, when they were not mentioned directly (OpenSpec
	// change group-mentions, D3).
	GroupID   string `json:"groupId,omitempty"`
	GroupName string `json:"groupName,omitempty"`
}

// MentionSink is implemented by sinks that also handle mentions. It is separate
// from Sink so existing Sink implementations keep compiling: Multi hands a
// mention only to the sinks that implement it.
type MentionSink interface {
	Mentioned(ctx context.Context, e Mentioned)
}

// Mentioned fans a mention out to every sink that implements MentionSink.
func (m Multi) Mentioned(ctx context.Context, e Mentioned) {
	fan(m, func(s MentionSink) { s.Mentioned(ctx, e) })
}

// Mentioned implements MentionSink.
func (Nop) Mentioned(context.Context, Mentioned) {}

// KindUnblocked: a task assigned to the recipient no longer waits for any open
// task, because someone else completed its last open blocker (OpenSpec change
// `task-dependencies`, design D9).
const KindUnblocked = "unblocked"

// Unblocked is emitted once per task that became ready to start in a committed
// batch, to its assignee when that is not the account that completed the blocker.
type Unblocked struct {
	AssigneeID   string `json:"assigneeId"`
	ActorID      string `json:"actorId"`
	ActorName    string `json:"actorName"`
	TaskID       string `json:"taskId"`
	TaskTitle    string `json:"taskTitle"`
	ProjectID    string `json:"projectId,omitempty"`
	ProjectName  string `json:"projectName,omitempty"`
	BlockerID    string `json:"blockerId"`
	BlockerTitle string `json:"blockerTitle"`
	At           int64  `json:"at"` // Unix ms, server time of the batch
}

// UnblockedSink is implemented by sinks that also handle unblocked tasks; like
// MentionSink it is separate from Sink so existing sinks keep compiling.
type UnblockedSink interface {
	Unblocked(ctx context.Context, e Unblocked)
}

// Unblocked fans the event out to every sink that implements UnblockedSink.
func (m Multi) Unblocked(ctx context.Context, e Unblocked) {
	fan(m, func(s UnblockedSink) { s.Unblocked(ctx, e) })
}

// Unblocked implements UnblockedSink.
func (Nop) Unblocked(context.Context, Unblocked) {}

// KindStatus: someone else completed or reopened a task assigned to the
// recipient (OpenSpec change assignee-notifications, design D1).
const KindStatus = "status"

// StatusChanged is emitted once per task whose completion changed in a
// committed batch, to its assignee when that is not the batch's author.
// Completed tells a completion from a reopening.
type StatusChanged struct {
	AssigneeID  string `json:"assigneeId"`
	ActorID     string `json:"actorId"`
	ActorName   string `json:"actorName"`
	TaskID      string `json:"taskId"`
	TaskTitle   string `json:"taskTitle"`
	ProjectID   string `json:"projectId,omitempty"`
	ProjectName string `json:"projectName,omitempty"`
	Completed   bool   `json:"completed"`
	At          int64  `json:"at"` // Unix ms, server time of the batch
}

// StatusSink is implemented by sinks that also handle status changes.
type StatusSink interface {
	StatusChanged(ctx context.Context, e StatusChanged)
}

// StatusChanged fans the event out to every sink that implements StatusSink.
func (m Multi) StatusChanged(ctx context.Context, e StatusChanged) {
	fan(m, func(s StatusSink) { s.StatusChanged(ctx, e) })
}

// StatusChanged implements StatusSink.
func (Nop) StatusChanged(context.Context, StatusChanged) {}

// Task page notification kinds (OpenSpec `task-pages`, design D9).
const (
	// KindPageReplied: a guest replied on one of the recipient's task pages.
	KindPageReplied = "page_replied"
	// KindPageCompleted: a guest completed (or reopened) a published task.
	KindPageCompleted = "page_completed"
)

// PageEvent is a guest's reply or completion on a task page, for its publisher.
// For an encrypted task TaskTitle and GuestName are empty: the server cannot read
// them, and the publisher's device fills in the title after decrypting.
type PageEvent struct {
	Kind        string `json:"-"`
	PublisherID string `json:"publisherId"`
	PageID      string `json:"pageId"`
	TaskID      string `json:"taskId"`
	TaskTitle   string `json:"taskTitle,omitempty"`
	GuestName   string `json:"guestName,omitempty"`
	Completed   bool   `json:"completed,omitempty"`
	Encrypted   bool   `json:"encrypted,omitempty"`
	At          int64  `json:"at"`
}

// PageSink is implemented by sinks that also handle task page events; like
// MentionSink it is separate from Sink so existing sinks keep compiling.
type PageSink interface {
	PageActivity(ctx context.Context, e PageEvent)
}

// PageActivity fans the event out to every sink that implements PageSink.
func (m Multi) PageActivity(ctx context.Context, e PageEvent) {
	fan(m, func(s PageSink) { s.PageActivity(ctx, e) })
}

// PageActivity implements PageSink.
func (Nop) PageActivity(context.Context, PageEvent) {}

// Automation rule notifications (OpenSpec change automation-rules, design D8):
// rule_fired when a rule with the notify action ran on a task, rule_paused when
// the server paused a rule that ran too often (once per pause).
const (
	KindRuleFired  = "rule_fired"
	KindRulePaused = "rule_paused"
)

// RuleEvent names the rule and, for rule_fired, the task. Names and titles go
// through e2ee.Display: an encrypted account's devices show their own text.
type RuleEvent struct {
	UserID    string `json:"-"`
	RuleID    string `json:"ruleId"`
	RuleName  string `json:"ruleName"`
	TaskID    string `json:"taskId,omitempty"`
	TaskTitle string `json:"taskTitle,omitempty"`
	At        int64  `json:"at"`
}

// RuleSink is implemented by sinks that also handle rule events; like
// MentionSink it is separate from Sink so existing sinks keep compiling.
type RuleSink interface {
	RuleFired(ctx context.Context, e RuleEvent)
	RulePaused(ctx context.Context, e RuleEvent)
}

// RuleFired fans the event out to every sink that implements RuleSink.
func (m Multi) RuleFired(ctx context.Context, e RuleEvent) {
	fan(m, func(s RuleSink) { s.RuleFired(ctx, e) })
}

// RulePaused fans the event out to every sink that implements RuleSink.
func (m Multi) RulePaused(ctx context.Context, e RuleEvent) {
	fan(m, func(s RuleSink) { s.RulePaused(ctx, e) })
}

// KindRoutine is a routine's Notify me step (OpenSpec change routines-engine,
// "Routine notices through channels"): the step's text with the routine's name
// and the run.
const KindRoutine = "routine"

// RoutineNotice is one Notify me step of one run. Text is the step's text as
// the routine produced it; the in-app inbox is the user's own, channels apply
// their content rules.
type RoutineNotice struct {
	UserID   string `json:"-"`
	RuleID   string `json:"ruleId"`
	RuleName string `json:"ruleName"`
	RunID    string `json:"runId"`
	StepID   string `json:"stepId"`
	Text     string `json:"text"`
	TaskID   string `json:"taskId,omitempty"`
	At       int64  `json:"at"`
}

// RoutineSink is implemented by sinks that deliver routine notices.
type RoutineSink interface {
	RoutineNotice(ctx context.Context, n RoutineNotice)
}

// RoutineNotice fans the notice out to every sink that implements RoutineSink.
func (m Multi) RoutineNotice(ctx context.Context, n RoutineNotice) {
	fan(m, func(s RoutineSink) { s.RoutineNotice(ctx, n) })
}

// Routine alerts in the bell (OpenSpec change routines-editor, design D11):
// routine_failed when a routine's run failed (at most one per routine and UTC
// day; later failures of the day update its count), routine_proposal when a
// routine's AI step left a proposal waiting (routines-ai-step). Never for test
// runs or runs the user started by hand; successes never notify.
const (
	KindRoutineFailed   = "routine_failed"
	KindRoutineProposal = "routine_proposal"
)

// RoutineAlert is one failed run (or waiting proposal) of a routine. Step is
// the failing step's position from 1, or -1 when the run failed before a step.
type RoutineAlert struct {
	UserID   string `json:"-"`
	RuleID   string `json:"ruleId"`
	RuleName string `json:"ruleName"`
	RunID    string `json:"runId"`
	Step     int    `json:"step"`
	StepKind string `json:"stepKind,omitempty"`
	Day      string `json:"day"`
	Count    int    `json:"count"`
	At       int64  `json:"at"`
}

// RoutineAlertSink is implemented by sinks that deliver routine alerts.
type RoutineAlertSink interface {
	RoutineFailed(ctx context.Context, a RoutineAlert)
}

// RoutineProposalSink is implemented by sinks that announce a routine's
// waiting proposal (routines-ai-step D2): one notification per run.
type RoutineProposalSink interface {
	RoutineProposal(ctx context.Context, a RoutineAlert)
}

// RoutineProposal fans the alert out to every sink that implements RoutineProposalSink.
func (m Multi) RoutineProposal(ctx context.Context, a RoutineAlert) {
	fan(m, func(s RoutineProposalSink) { s.RoutineProposal(ctx, a) })
}

// RoutineFailed fans the alert out to every sink that implements RoutineAlertSink.
func (m Multi) RoutineFailed(ctx context.Context, a RoutineAlert) {
	fan(m, func(s RoutineAlertSink) { s.RoutineFailed(ctx, a) })
}

// KindRoutinePausedShared: a shared project's routine paused because the
// person it runs as no longer edits the project (OpenSpec change
// routines-shared, D9). Sent to the project's owner, admins and editors.
const KindRoutinePausedShared = "routine_paused_shared"

// RoutinePausedShared is one routine of a shared project that paused. Reason
// is run_as_left or run_as_viewer; names are as people see them.
type RoutinePausedShared struct {
	UserID      string `json:"-"`
	RuleID      string `json:"ruleId"`
	RuleName    string `json:"ruleName"`
	ProjectID   string `json:"projectId"`
	ProjectName string `json:"projectName"`
	RunAsName   string `json:"runAsName"`
	Reason      string `json:"reason"`
	At          int64  `json:"at"`
}

// RoutinePausedSink is implemented by sinks that announce a paused shared routine.
type RoutinePausedSink interface {
	RoutinePausedShared(ctx context.Context, e RoutinePausedShared)
}

// RoutinePausedShared fans the event out to every sink that implements RoutinePausedSink.
func (m Multi) RoutinePausedShared(ctx context.Context, e RoutinePausedShared) {
	fan(m, func(s RoutinePausedSink) { s.RoutinePausedShared(ctx, e) })
}

// KindMemberInvitation: someone who shares nothing with the recipient asked to
// add them to a project or workspace (OpenSpec change member-add-consent, D5).
const KindMemberInvitation = "member_invitation"

// MemberInvited is emitted once when an invitation to an existing account is
// stored. Target is "project" or "workspace"; TargetName is the project's or
// workspace's name as shown to people (e2ee.Display for a project).
type MemberInvited struct {
	RecipientID  string `json:"-"`
	InvitationID string `json:"invitationId"`
	Target       string `json:"target"`
	TargetID     string `json:"targetId"`
	TargetName   string `json:"targetName,omitempty"`
	InviterID    string `json:"inviterId"`
	InviterName  string `json:"inviterName"`
	Role         string `json:"role"`
	At           int64  `json:"at"`
}

// InvitationSink is implemented by sinks that also handle membership
// invitations; like MentionSink it is separate from Sink so existing sinks
// keep compiling.
type InvitationSink interface {
	MemberInvited(ctx context.Context, e MemberInvited)
}

// MemberInvited fans the event out to every sink that implements InvitationSink.
func (m Multi) MemberInvited(ctx context.Context, e MemberInvited) {
	fan(m, func(s InvitationSink) { s.MemberInvited(ctx, e) })
}

// MemberInvited implements InvitationSink.
func (Nop) MemberInvited(context.Context, MemberInvited) {}

// Completed is emitted once per task completed in a committed batch, whoever
// completed it and whoever it is assigned to (OpenSpec change
// withdraw-reminder-pushes). SeriesID is set for the occurrence record of a
// repeating task: its reminders live on the series. It is not a notification
// for a person: a sink uses it to withdraw what is no longer needed, such as a
// reminder's notification on the devices that showed it.
type Completed struct {
	TaskID   string `json:"taskId"`
	SeriesID string `json:"seriesId,omitempty"`
	At       int64  `json:"at"`
}

// CompletedSink is implemented by sinks that also handle completions; like
// MentionSink it is separate from Sink so existing sinks keep compiling.
type CompletedSink interface {
	TaskCompleted(ctx context.Context, e Completed)
}

// TaskCompleted fans the event out to every sink that implements CompletedSink.
func (m Multi) TaskCompleted(ctx context.Context, e Completed) {
	fan(m, func(s CompletedSink) { s.TaskCompleted(ctx, e) })
}

// TaskCompleted implements CompletedSink.
func (Nop) TaskCompleted(context.Context, Completed) {}

// ReminderSettled is emitted once per reminder that was snoozed or dismissed in
// a committed batch after a push for it went out (GitHub issue #3427): the
// notification it left on the user's other devices is stale. UserID owns the
// reminder (its personal scope).
type ReminderSettled struct {
	UserID string `json:"userId"`
	TaskID string `json:"taskId"`
	At     int64  `json:"at"`
}

// ReminderSettledSink is implemented by sinks that withdraw a settled
// reminder's notification; separate from Sink so existing sinks keep compiling.
type ReminderSettledSink interface {
	ReminderSettled(ctx context.Context, e ReminderSettled)
}

// ReminderSettled fans the event out to every sink that implements ReminderSettledSink.
func (m Multi) ReminderSettled(ctx context.Context, e ReminderSettled) {
	fan(m, func(s ReminderSettledSink) { s.ReminderSettled(ctx, e) })
}

// ReminderSettled implements ReminderSettledSink.
func (Nop) ReminderSettled(context.Context, ReminderSettled) {}

// KindListChanged: someone else changed the tasks of a shared project the
// recipient follows with "Notify me of changes" (OpenSpec change
// shared-list-alerts, design D3).
const KindListChanged = "list_changed"

// ListChanged is emitted once per recipient and project in a committed batch
// that changed the project's tasks. TaskIDs are the distinct tasks the batch
// changed there, in batch order. The bell keeps one unread entry per project
// (InApp merges into it: ActorNames and Count are the merged values); a sink
// that sends gathers events itself (design D4, D5).
type ListChanged struct {
	RecipientID string   `json:"-"`
	ProjectID   string   `json:"projectId"`
	ProjectName string   `json:"projectName"`
	ActorID     string   `json:"actorId"`
	ActorName   string   `json:"actorName"`
	TaskIDs     []string `json:"taskIds"`
	// TaskTitles are the titles of the first TaskIDs, at most MaxListTitles,
	// as people see them (e2ee.Display): for a push that may carry them. The
	// bell does not store them; devices show their own.
	TaskTitles []string `json:"-"`
	At         int64    `json:"at"` // Unix ms, server time of the batch
}

// MaxListTitles bounds the task titles a ListChanged carries.
const MaxListTitles = 5

// ListSink is implemented by sinks that handle shared list changes; like
// MentionSink it is separate from Sink so existing sinks keep compiling.
type ListSink interface {
	ListChanged(ctx context.Context, e ListChanged)
}

// ListChanged fans the event out to every sink that implements ListSink.
func (m Multi) ListChanged(ctx context.Context, e ListChanged) {
	fan(m, func(s ListSink) { s.ListChanged(ctx, e) })
}

// ListChanged implements ListSink.
func (Nop) ListChanged(context.Context, ListChanged) {}

// Habit partners (OpenSpec change habit-partners): an invitation to be a
// partner, a cheer (or wave, or sealed note left or opened), and a thank you.
const (
	KindHabitInvitation = "habit_invitation"
	KindHabitCheer      = "habit_cheer"
	KindHabitThanks     = "habit_thanks"
)

// HabitPartnerEvent is what a habit partner notification carries. Cheer is the
// kind of message ("cheer", "wave", "sealed"); a sealed note's text never
// travels before it opens. HabitID is the recipient's own habit, empty for one
// who only watches.
type HabitPartnerEvent struct {
	Kind          string `json:"-"`
	RecipientID   string `json:"-"`
	PartnershipID string `json:"partnershipId"`
	ActorID       string `json:"actorId"`
	ActorName     string `json:"actorName"`
	HabitID       string `json:"habitId,omitempty"`
	HabitTitle    string `json:"habitTitle"`
	Mode          string `json:"mode,omitempty"`
	Cheer         string `json:"cheer,omitempty"`
	Text          string `json:"text,omitempty"`
	At            int64  `json:"at"`
}
