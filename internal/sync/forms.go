package sync

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"net/mail"
	"regexp"
	"slices"
	"strings"
	"unicode/utf8"

	"github.com/OpenTodoApp/opentodo/internal/e2ee"
)

// Service desks and request forms (OpenSpec change desk-forms). The values a
// form and a request carry: the requester, a form's fields and its presets.
// Each is one whole value, checked strictly (no unknown members) so a device
// and the server read it the same way.

// Request statuses (desk-forms D2). A value a client does not know reads as open.
const (
	RequestNew      = "new"
	RequestOpen     = "open"
	RequestWaiting  = "waiting"
	RequestResolved = "resolved"
	RequestClosed   = "closed"
)

// RequestStatuses lists every status in workflow order.
var RequestStatuses = []string{RequestNew, RequestOpen, RequestWaiting, RequestResolved, RequestClosed}

// CommentPublic is the visibility of a comment the requester of a request sees.
const CommentPublic = "public"

// Limits of a form (desk-forms D3).
const (
	MaxFormFields   = 20
	MaxFormLabel    = 100
	MaxFormHelp     = 300
	MaxRequesterLen = 40 // what a reply on the request page carries as its name
	MaxEmailLen     = 254
	maxFormLabels   = 20
)

// The form route's own values beside the fields (desk-forms D5): the hidden
// field a bot fills and the signed load time. With name and email, no field
// key may take them.
const (
	FormHoneypotKey = "website"
	FormStampKey    = "stamp"
)

// Requester is who opened a request.
type Requester struct {
	Name  string `json:"name"`
	Email string `json:"email"`
}

// FormField is one field of a request form: which task field it fills.
type FormField struct {
	Key      string `json:"key"`
	Target   string `json:"target"`
	Label    string `json:"label"`
	Help     string `json:"help,omitempty"`
	Required bool   `json:"required,omitempty"`
	Kind     string `json:"kind,omitempty"`
}

// FormPresets are what every request from a form starts with.
type FormPresets struct {
	Labels     []string `json:"labels,omitempty"`
	SectionID  string   `json:"section_id,omitempty"`
	AssigneeID string   `json:"assignee_id,omitempty"`
	Priority   int      `json:"priority,omitempty"`
	Billable   bool     `json:"billable,omitempty"`
}

// FormTargets are the task fields a form field may fill; a custom field is
// "field:<definition-id>".
var FormTargets = []string{"title", "description", "priority", "due", "deadline"}

// FieldTargetPrefix starts a target naming one of the desk's custom fields.
const FieldTargetPrefix = "field:"

var formKey = regexp.MustCompile(`^[a-z0-9_-]{1,40}$`)

// strictDecode decodes raw into v, refusing unknown members and trailing data.
func strictDecode(raw json.RawMessage, v any) error {
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.DisallowUnknownFields()
	if err := dec.Decode(v); err != nil {
		return err
	}
	if dec.More() {
		return errors.New("trailing data")
	}
	return nil
}

// oneLine reports whether s is 1 to max characters on one line after trimming.
func oneLine(s string, max int) bool {
	s = strings.TrimSpace(s)
	n := utf8.RuneCountInString(s)
	return n >= 1 && n <= max && !strings.ContainsAny(s, "\r\n")
}

// ValidEmail reports whether s is one plain address (no display name) of at
// most MaxEmailLen bytes.
func ValidEmail(s string) bool {
	if s == "" || len(s) > MaxEmailLen || strings.ContainsAny(s, " \r\n<>") {
		return false
	}
	a, err := mail.ParseAddress(s)
	return err == nil && a.Address == s
}

// Validate checks a plaintext requester.
func (q Requester) Validate() error {
	if !oneLine(q.Name, MaxRequesterLen) {
		return fmt.Errorf("requester name must be one line of 1 to %d characters", MaxRequesterLen)
	}
	if !ValidEmail(q.Email) {
		return errors.New("requester email must be one email address")
	}
	return nil
}

func isCiphertextString(raw json.RawMessage) bool {
	var s string
	return json.Unmarshal(raw, &s) == nil && e2ee.IsCiphertext(s)
}

// checkRequester accepts ciphertext or a plaintext {name, email}.
func checkRequester(raw json.RawMessage) error {
	if isCiphertextString(raw) {
		return nil
	}
	var q Requester
	if err := strictDecode(raw, &q); err != nil {
		return errors.New(`must be null or {"name": text, "email": address}`)
	}
	return q.Validate()
}

// DecodeRequester reads a stored requester; ok is false for null, ciphertext
// or anything invalid.
func DecodeRequester(raw json.RawMessage) (Requester, bool) {
	var q Requester
	if IsNull(raw) || strictDecode(raw, &q) != nil || q.Validate() != nil {
		return Requester{}, false
	}
	return q, true
}

// IsRequest reports whether a task carries a requester (plaintext or not).
func IsRequest(task Entity) bool { return !IsNull(task["requester"]) }

// ValidTarget reports whether t is a task field a form may fill.
func ValidTarget(t string) bool {
	if id, ok := strings.CutPrefix(t, FieldTargetPrefix); ok {
		return id != "" && len(id) <= MaxIDLen
	}
	return slices.Contains(FormTargets, t)
}

// ValidateFormFields checks a plaintext field list: at most MaxFormFields
// entries with distinct keys and targets, valid targets and bounded text, and
// exactly one title field, which is required.
func ValidateFormFields(fields []FormField) error {
	if len(fields) > MaxFormFields {
		return fmt.Errorf("a form has at most %d fields", MaxFormFields)
	}
	keys, targets := map[string]bool{}, map[string]bool{}
	title := false
	for i, f := range fields {
		switch {
		case !formKey.MatchString(f.Key):
			return fmt.Errorf("field %d: key must be 1 to 40 lower-case letters, digits, hyphens or underscores", i+1)
		case f.Key == "name" || f.Key == "email" || f.Key == FormHoneypotKey || f.Key == FormStampKey || keys[f.Key]:
			return fmt.Errorf("field %d: key %q is taken", i+1, f.Key)
		case !ValidTarget(f.Target) || targets[f.Target]:
			return fmt.Errorf("field %d: target must be one of title, description, priority, due, deadline or field:<id>, each once", i+1)
		case !oneLine(f.Label, MaxFormLabel):
			return fmt.Errorf("field %d: label must be one line of 1 to %d characters", i+1, MaxFormLabel)
		case utf8.RuneCountInString(f.Help) > MaxFormHelp:
			return fmt.Errorf("field %d: help must be at most %d characters", i+1, MaxFormHelp)
		case len(f.Kind) > 20:
			return fmt.Errorf("field %d: kind must be at most 20 characters", i+1)
		}
		keys[f.Key], targets[f.Target] = true, true
		if f.Target == "title" {
			if !f.Required {
				return errors.New("the title field must be required")
			}
			title = true
		}
	}
	if len(fields) > 0 && !title {
		return errors.New("a form needs a title field")
	}
	return nil
}

// checkFormFields accepts ciphertext or a plaintext field list.
func checkFormFields(raw json.RawMessage) error {
	if isCiphertextString(raw) {
		return nil
	}
	var fields []FormField
	if IsNull(raw) || strictDecode(raw, &fields) != nil {
		return errors.New("must be a list of {key, target, label, help?, required?, kind?}")
	}
	return ValidateFormFields(fields)
}

// DecodeFormFields reads a stored field list; ok is false for ciphertext or
// anything invalid.
func DecodeFormFields(raw json.RawMessage) ([]FormField, bool) {
	var fields []FormField
	if len(raw) == 0 {
		return nil, true
	}
	if strictDecode(raw, &fields) != nil || ValidateFormFields(fields) != nil {
		return nil, false
	}
	return fields, true
}

// Validate checks presets: label ids, a section, an assignee, a priority from
// 1 to 4 (0 for none).
func (p FormPresets) Validate() error {
	if len(p.Labels) > maxFormLabels {
		return fmt.Errorf("presets: at most %d labels", maxFormLabels)
	}
	for _, id := range append(append([]string{}, p.Labels...), p.SectionID, p.AssigneeID) {
		if len(id) > MaxIDLen {
			return errors.New("presets: ids are at most 64 characters")
		}
	}
	if p.Priority < 0 || p.Priority > 4 {
		return errors.New("presets: priority must be from 1 to 4")
	}
	return nil
}

func checkFormPresets(raw json.RawMessage) error {
	var p FormPresets
	if err := strictDecode(raw, &p); err != nil {
		return errors.New("must be null or {labels?, section_id?, assignee_id?, priority?, billable?}")
	}
	return p.Validate()
}

// DecodeFormPresets reads stored presets (zero for null or anything invalid).
func DecodeFormPresets(raw json.RawMessage) FormPresets {
	var p FormPresets
	if IsNull(raw) || strictDecode(raw, &p) != nil || p.Validate() != nil {
		return FormPresets{}
	}
	return p
}

// The longest name beside a form's logo and the longest introduction, in
// characters (desk-form-look D1).
const (
	MaxFormBrand = 60
	MaxFormIntro = 500
)

// formText decodes a look's text value, reporting ok=false for a value that is
// not a string and skip=true for ciphertext, which the server can't read.
func formText(raw json.RawMessage) (s string, skip bool, err error) {
	if err := json.Unmarshal(raw, &s); err != nil {
		return "", false, errors.New("must be a string")
	}
	return s, e2ee.IsCiphertext(s), nil
}

// checkFormBrand accepts "", ciphertext or one line of at most MaxFormBrand characters.
func checkFormBrand(raw json.RawMessage) error {
	s, skip, err := formText(raw)
	if err != nil || skip || s == "" {
		return err
	}
	if !oneLine(s, MaxFormBrand) || !utf8.ValidString(s) {
		return fmt.Errorf("must be one line of at most %d characters", MaxFormBrand)
	}
	return nil
}

// checkFormIntro accepts "", ciphertext or text of at most MaxFormIntro characters.
func checkFormIntro(raw json.RawMessage) error {
	s, skip, err := formText(raw)
	if err != nil || skip {
		return err
	}
	if !utf8.ValidString(s) || utf8.RuneCountInString(s) > MaxFormIntro {
		return fmt.Errorf("must be at most %d characters", MaxFormIntro)
	}
	return nil
}

// FormAccent is a form's colour as the app derives a custom accent
// (accent-colour D4): the picked colour and its light, dark, on-accent and
// optional dark-button values, each "#rrggbb".
type FormAccent struct {
	Input  string `json:"input"`
	Light  string `json:"light"`
	Dark   string `json:"dark"`
	On     string `json:"on"`
	Button string `json:"button,omitempty"`
}

var hexColour = regexp.MustCompile(`^#[0-9a-f]{6}$`)

// Validate checks that every value is a lower-case "#rrggbb".
func (a FormAccent) Validate() error {
	for _, v := range []string{a.Input, a.Light, a.Dark, a.On} {
		if !hexColour.MatchString(v) {
			return errors.New(`accent values must be colours "#rrggbb"`)
		}
	}
	if a.Button != "" && !hexColour.MatchString(a.Button) {
		return errors.New(`accent values must be colours "#rrggbb"`)
	}
	return nil
}

// checkFormAccent accepts a FormAccent (null is handled by orNull).
func checkFormAccent(raw json.RawMessage) error {
	var a FormAccent
	if err := strictDecode(raw, &a); err != nil {
		return errors.New(`must be {input, light, dark, on, button?}`)
	}
	return a.Validate()
}

// DecodeFormAccent reads a form's colour, or nil when it has none or it is unreadable.
func DecodeFormAccent(raw json.RawMessage) *FormAccent {
	if IsNull(raw) {
		return nil
	}
	var a FormAccent
	if strictDecode(raw, &a) != nil || a.Validate() != nil {
		return nil
	}
	return &a
}
