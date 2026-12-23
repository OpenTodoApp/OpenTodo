package assistant

import (
	"maps"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/agenttools"
	"github.com/OpenTodoApp/opentodo/internal/ruleval"
)

// The on-device assistant's manifest (OpenSpec change assistant-on-device, design
// D8): everything the browser's loop needs from the server's assistant, built
// from the one tool registry so the device can never offer a second toolset.
// A test keeps web/src/lib/assistantDevice/manifest.json equal to it.

// ManifestVersion is bumped when the manifest's shape changes.
const ManifestVersion = 1

// DeviceNote is added to the system text of an on-device turn: which tool
// arguments the device does not offer (design D8).
const DeviceNote = "This assistant runs on the user's device and reads the tasks stored there. On this device you cannot set custom field values, repeat rules, locations or origins, reply to comments, or page through results; when asked, say that this is not possible here."

// deviceTool names a registry tool the device offers and the arguments it
// keeps: top-level ones, and for item lists the list's name and its items' ones.
// drop is a sentence of the registry's description that does not hold on the
// device (a test checks the description still has it).
type deviceTool struct {
	name     string
	keep     []string
	itemList string
	itemKeep []string
	drop     string
}

// deviceTools is the device subset in the registry's order (design D8).
var deviceTools = []deviceTool{
	{name: "list_projects", keep: []string{"include_archived"}},
	{name: "list_tasks", keep: []string{"view", "project_id", "label", "priority", "due_from", "due_to", "include_completed", "blocked", "limit", "timezone"}},
	{name: "get_task", keep: []string{"id", "timezone"}},
	{name: "search_tasks", keep: []string{"query", "include_completed", "limit", "timezone"}},
	{name: "today_summary", keep: []string{"timezone"}},
	// The reads of OpenSpec change assistant-device-reads, pinned by read.vectors.json.
	{name: "list_frames", keep: []string{"from", "to", "timezone"}},
	// assistant-time-blocks: the same free stretches from the device's rows (readFreeTime.ts).
	{name: "find_free_time", keep: []string{"from", "to", "min_minutes", "day_start_hour", "day_end_hour", "timezone"}},
	{name: "list_notes", keep: []string{"source", "project_id", "label_id", "limit"}},
	// The device holds the decrypted notes, so it searches them itself.
	{name: "search_notes", keep: []string{"query", "source", "project_id", "label_id", "limit"}, drop: " Not available on an end-to-end encrypted account."},
	{name: "get_note", keep: []string{"id", "kind"}},
	{name: "list_slots", keep: []string{"from", "to", "timezone"}},
	{name: "list_time_entries", keep: []string{"task_id", "from", "to", "running", "timezone", "limit"}},
	{name: "create_tasks", keep: []string{"items"}, itemList: "items", itemKeep: []string{"id", "title", "description", "project_id", "section_id", "parent_id", "priority", "due", "labels", "estimate_minutes", "deadline", "start", "evening", "span", "blocked_by"}},
	{name: "update_tasks", keep: []string{"updates"}, itemList: "updates", itemKeep: []string{"id", "title", "description", "priority", "labels", "estimate_minutes", "deadline", "start", "evening", "span", "blocked_by"}, drop: " Set parent_id to make an existing task a subtask, or pass null to detach it."},
	{name: "complete_tasks", keep: []string{"ids", "timezone"}},
	{name: "reopen_tasks", keep: []string{"ids"}},
	{name: "move_tasks", keep: []string{"ids", "project_id", "section_id"}},
	{name: "schedule_tasks", keep: []string{"ids", "due"}},
	{name: "create_project", keep: []string{"name", "color", "parent_id"}},
	{name: "create_label", keep: []string{"name", "color"}},
	{name: "add_comment", keep: []string{"task_id", "body"}},
	{name: "trash_tasks", keep: []string{"ids"}},
}

// ManifestTool is one tool as the device offers it.
type ManifestTool struct {
	Name        string         `json:"name"`
	Kind        string         `json:"kind"`
	Description string         `json:"description"`
	InputSchema map[string]any `json:"input_schema"`
	// Strict is the schema for Anthropic's strict tools, StrictNullable the
	// one for Gemini (no type lists): both from strictSchema.
	Strict         map[string]any `json:"strict_schema"`
	StrictNullable map[string]any `json:"strict_nullable_schema"`
}

// ManifestSkill is a built-in skill with what the device needs to run it.
type ManifestSkill struct {
	agenttools.Skill
	Instructions string   `json:"instructions"`
	Tools        []string `json:"tools"`
}

// Manifest is the generated file.
type Manifest struct {
	Version        int               `json:"version"`
	Rules          string            `json:"rules"`
	DeviceNote     string            `json:"device_note"`
	Notice         string            `json:"notice"`
	UntrustedNote  string            `json:"untrusted_note"`
	ImagesNote     string            `json:"images_note"`
	Views          map[string]string `json:"views"`
	Messages       map[string]string `json:"messages"`
	Limits         map[string]int    `json:"limits"`
	AnthropicModel string            `json:"default_anthropic_model"`
	AnthropicList  []string          `json:"anthropic_models"`
	Endpoints      map[string]string `json:"endpoints"`
	Tools          []ManifestTool    `json:"tools"`
	Skills         []ManifestSkill   `json:"skills"`
	// ViewDisplay is the display tools each view suggests to a skill turn (assistant-project-blocks D2).
	ViewDisplay map[string][]string `json:"view_display"`
	// AlwaysDisplay is the display tools every turn offers, a skill's included (assistant-followups).
	AlwaysDisplay []string `json:"always_display"`
	// RoutineDraft is Describe it on the device (routines-describe-it D5).
	RoutineDraft DraftManifest `json:"routine_draft"`
	// OpenProposal is how a turn amends an open proposal (assistant-proposal-editing D3).
	OpenProposal OpenManifest `json:"open_proposal"`
	// Memory is the memory items' note in the instructions, their limits and
	// remember (assistant-memory D2, D3).
	Memory MemoryManifest `json:"memory"`
	// Routine is a routine's AI step on the device (routines-ai-step D7,
	// assistant-routine-blocks D1).
	Routine RoutineManifest `json:"routine"`
	// Lean is the write tools on request (assistant-lean-tools D1): the note in
	// a turn's instructions and propose_changes' messages; the tool itself is in
	// Tools with kind "meta".
	Lean LeanManifest `json:"lean"`
}

// LeanManifest is what a device needs to offer the write tools on request.
type LeanManifest struct {
	Note       string `json:"note"`
	Result     string `json:"result"`
	NotOffered string `json:"not_offered"`
}

// RoutineManifest is what a device needs to run an AI step like the server:
// the fixed instructions, the note and tools of a step that may show blocks,
// its rounds and the run's most blocks.
type RoutineManifest struct {
	System    string   `json:"system"`
	ShowNote  string   `json:"show_note"`
	Tools     []string `json:"tools"`
	MaxRounds int      `json:"max_rounds"`
	MaxBlocks int      `json:"max_blocks"`
}

// MemoryManifest is what a device needs to send memory and run remember.
type MemoryManifest struct {
	Note     string            `json:"note"`
	MaxItems int               `json:"max_items"`
	MaxText  int               `json:"max_text"`
	Messages map[string]string `json:"messages"`
	Tool     ManifestTool      `json:"tool"`
}

// OpenManifest is the open proposal's note in the instructions, its most items
// and the tool that drops items, offered only with an open proposal.
type OpenManifest struct {
	Note     string       `json:"note"`
	MaxItems int          `json:"max_items"`
	Tool     ManifestTool `json:"tool"`
}

// DraftManifest is what a device needs to draft a routine like the server:
// the fixed instructions, each kind's catalogue line, the tool and limits.
type DraftManifest struct {
	System      string            `json:"system"`
	StepLines   map[string]string `json:"step_lines"`
	Order       []string          `json:"order"`
	ContextNote string            `json:"context_note"`
	Tool        ManifestTool      `json:"tool"`
	Limits      map[string]int    `json:"limits"`
}

// draftManifest builds the device's Describe it part.
func draftManifest() DraftManifest {
	d := DraftManifest{System: DraftSystem, StepLines: map[string]string{}, ContextNote: DraftContextNote,
		Limits: map[string]int{"max_text": MaxDraftText, "max_tokens": DraftTokens, "max_names": MaxDraftNames}}
	for _, k := range ruleval.Steps {
		if DraftOffered(k.Kind) {
			d.StepLines[k.Kind] = DraftStepLine(k)
			d.Order = append(d.Order, k.Kind)
		}
	}
	t := DraftToolDef()
	d.Tool = ManifestTool{Name: t.Name, Kind: "write", Description: t.Description, InputSchema: t.Schema, Strict: strictSchema(t.Schema, false), StrictNullable: strictSchema(t.Schema, true)}
	return d
}

// DeviceManifest builds the manifest from the registry's definitions for an
// in-app caller (the device works on decrypted rows, so schemas are plain).
func DeviceManifest(reg *agenttools.Registry) Manifest {
	defs := map[string]agenttools.Definition{}
	for _, d := range reg.Definitions(Caller("device")) {
		defs[d.Name] = d
	}
	m := Manifest{
		Version: ManifestVersion, Rules: SystemRules, DeviceNote: DeviceNote, Notice: agenttools.Notice, UntrustedNote: UntrustedNote, ImagesNote: ImagesNote,
		Views: views,
		Messages: map[string]string{"refusal": RefusalMessage, "cut_off": CutOffMessage, "round_limit": RoundLimitMessage,
			"block_limit": BlockLimitMessage, "not_found": NotFoundMessage, "choice_asked": ChoiceAskedMessage,
			"followups_shown": FollowupsShownMessage, "followups_once": FollowupsOnceMessage, "followups_choice": FollowupsChoiceMessage,
			"followups_no_text": FollowupsNoTextMessage, "one_task": OneTaskMessage},
		Limits: map[string]int{"max_rounds": MaxRounds, "max_output_tokens": MaxOutputTokens, "max_entities": MaxEntities, "max_items": agenttools.MaxItems,
			"max_images": MaxImages, "max_image_bytes": MaxImageBytes, "max_blocks": MaxBlocks, "max_block_ids": MaxBlockIDs},
		AnthropicModel: DefaultAnthropicModel, AnthropicList: AnthropicModels,
		Endpoints:    map[string]string{Anthropic: "https://api.anthropic.com/v1", OpenAI: OpenAIBaseURL, Gemini: GeminiBaseURL},
		RoutineDraft: draftManifest(), ViewDisplay: ViewDisplayTools(), AlwaysDisplay: AlwaysDisplayTools(),
		Routine: RoutineManifest{System: RoutineSystem, ShowNote: RoutineShowNote, Tools: append([]string{}, RoutineShowTools...), MaxRounds: MaxRoutineRounds, MaxBlocks: MaxBlocks},
		Lean:    LeanManifest{Note: LeanNote, Result: ProposeResult, NotOffered: NotOfferedMessage},
		OpenProposal: OpenManifest{Note: OpenProposalNote, MaxItems: MaxOpenProposal, Tool: ManifestTool{Name: DropTool.Name, Kind: "proposal", Description: DropTool.Description,
			InputSchema: DropTool.Schema, Strict: strictSchema(DropTool.Schema, false), StrictNullable: strictSchema(DropTool.Schema, true)}},
		Memory: MemoryManifest{Note: MemoryNote, MaxItems: MaxMemoryItems, MaxText: MaxMemoryText,
			Messages: map[string]string{"full": MemoryFullMessage, "duplicate": MemoryDuplicateMessage, "invalid": MemoryInvalidMessage, "proposed": MemoryProposedNote, "unavailable": memoryUnavailableReason},
			Tool: ManifestTool{Name: RememberTool.Name, Kind: "memory", Description: RememberTool.Description, InputSchema: RememberTool.Schema,
				Strict: strictSchema(RememberTool.Schema, false), StrictNullable: strictSchema(RememberTool.Schema, true)}},
	}
	offered := map[string]bool{}
	for _, t := range deviceTools {
		d, ok := defs[t.name]
		if !ok {
			continue
		}
		offered[t.name] = true
		schema := prune(d.InputSchema, t.keep)
		if t.itemList != "" {
			props := schema["properties"].(map[string]any)
			list := copyMap(props[t.itemList].(map[string]any))
			list["items"] = prune(list["items"].(map[string]any), t.itemKeep)
			props[t.itemList] = list
		}
		m.Tools = append(m.Tools, ManifestTool{Name: d.Name, Kind: string(d.Kind), Description: strings.Replace(d.Description, t.drop, "", 1), InputSchema: schema,
			Strict: strictSchema(schema, false), StrictNullable: strictSchema(schema, true)})
	}
	// The display tools (assistant-generative-ui D1): the same definitions as the server's.
	for _, d := range DisplayTools {
		m.Tools = append(m.Tools, ManifestTool{Name: d.Name, Kind: "display", Description: d.Description, InputSchema: d.Schema,
			Strict: strictSchema(d.Schema, false), StrictNullable: strictSchema(d.Schema, true)})
	}
	m.Tools = append(m.Tools, ManifestTool{Name: ProposeTool.Name, Kind: "meta", Description: ProposeTool.Description, InputSchema: ProposeTool.Schema,
		Strict: strictSchema(ProposeTool.Schema, false), StrictNullable: strictSchema(ProposeTool.Schema, true)})
	for _, sk := range agenttools.Skills {
		// The device has no habit tools: the habit skills run on the server only (habits-assistant).
		if agenttools.IsHabitSkill(sk.ID) {
			continue
		}
		ms := ManifestSkill{Skill: sk, Instructions: sk.Instructions, Tools: []string{}}
		for _, name := range sk.Tools {
			if offered[name] {
				ms.Tools = append(ms.Tools, name)
			}
		}
		ms.Tools = append(ms.Tools, SkillDisplayTools(sk.ID)...)
		m.Skills = append(m.Skills, ms)
	}
	return m
}

func copyMap(in map[string]any) map[string]any {
	out := make(map[string]any, len(in))
	maps.Copy(out, in)
	return out
}

// prune keeps the named properties of an object schema (and their required entries).
func prune(schema map[string]any, keep []string) map[string]any {
	out := copyMap(schema)
	props, _ := schema["properties"].(map[string]any)
	np := map[string]any{}
	want := map[string]bool{}
	for _, k := range keep {
		want[k] = true
		if v, ok := props[k]; ok {
			np[k] = v
		}
	}
	out["properties"] = np
	var req []string
	switch r := schema["required"].(type) {
	case []string:
		req = r
	case []any:
		for _, v := range r {
			if s, ok := v.(string); ok {
				req = append(req, s)
			}
		}
	}
	var kept []string
	for _, r := range req {
		if want[r] {
			kept = append(kept, r)
		}
	}
	if len(kept) > 0 {
		out["required"] = kept
	} else {
		delete(out, "required")
	}
	return out
}
