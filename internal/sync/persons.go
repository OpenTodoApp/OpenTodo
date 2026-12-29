package sync

import (
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/OpenTodoApp/opentodo/internal/e2ee"
)

// The people a user keeps (OpenSpec change people, design D1). people.go holds
// a task's assignees; a person here has no account.

// Limits of a person. MaxPersonName is also the longest name a task waits on.
const (
	MaxPersonName     = 80
	MaxPersonWays     = 30
	MaxPersonWayLabel = 40
	MaxPersonWayValue = 500
	MaxPersonDates    = 20
	MaxPersonDetails  = 30
	MaxPersonPlace    = 120
	// MaxPersonPicture is the longest photo or cover in bytes, as a data URL or
	// its ciphertext (person-pictures D1): any op value's limit, which the device
	// keeps under by shrinking the picture.
	MaxPersonPicture = MaxValueBytes - 2
	// MaxPersonCard bounds, in bytes, what a contacts app keeps in a person: below
	// what a write may hold, with room for its encryption.
	MaxPersonCard = 32_000
	// MaxCircleRule bounds a circle's rule, in bytes.
	MaxCircleRule = 2_000
)

// PersonWayKinds are the ways to reach a person.
var PersonWayKinds = []string{"phone", "email", "address", "link"}

// PersonWay is one way to reach a person.
type PersonWay struct {
	Kind  string `json:"kind"`
	Label string `json:"label"`
	Value string `json:"value"`
}

// PersonDetail is a line of the user's own about a person, such as their shoe size.
type PersonDetail struct {
	Label string `json:"label"`
	Value string `json:"value"`
}

// PersonDateKinds are the kinds of day kept for a person.
var PersonDateKinds = []string{"birthday", "other"}

// PersonDate is a day that comes round every year: "YYYY-MM-DD", or "--MM-DD"
// when the year is not known.
type PersonDate struct {
	Kind  string `json:"kind"`
	Label string `json:"label"`
	Date  string `json:"date"`
}

// Day reads the date; year is 0 when it is not known.
func (d PersonDate) Day() (year int, month time.Month, day int, ok bool) {
	s, known := d.Date, true
	if md, cut := strings.CutPrefix(s, "--"); cut {
		// A leap year, so that 29 February is a day.
		s, known = "2000-"+md, false
	}
	t, err := time.Parse(time.DateOnly, s)
	if err != nil {
		return 0, 0, 0, false
	}
	if known {
		// Two typed digits are not a year.
		if year = t.Year(); year < 1000 {
			return 0, 0, 0, false
		}
	}
	return year, t.Month(), t.Day(), true
}

// checkPersonName accepts one line of 1 to MaxPersonName characters after
// trimming, or ciphertext.
func checkPersonName(raw json.RawMessage) error {
	var v string
	if err := json.Unmarshal(raw, &v); err != nil || IsNull(raw) {
		return errors.New("must be a string")
	}
	if !e2ee.IsCiphertext(v) && !oneLine(v, MaxPersonName) {
		return fmt.Errorf("must be one line of 1 to %d characters", MaxPersonName)
	}
	return nil
}

// checkCircleRule accepts "", a JSON object of at most MaxCircleRule bytes or
// ciphertext. What the conditions are is the readers' matter, so that a newer app
// may add one.
func checkCircleRule(raw json.RawMessage) error {
	var v string
	if err := json.Unmarshal(raw, &v); err != nil || IsNull(raw) {
		return errors.New("must be a string")
	}
	if v == "" || e2ee.IsCiphertext(v) {
		return nil
	}
	var rule map[string]json.RawMessage
	if len(v) > MaxCircleRule || json.Unmarshal([]byte(v), &rule) != nil || rule == nil {
		return fmt.Errorf("must be empty or a JSON object of at most %d bytes", MaxCircleRule)
	}
	return nil
}

// checkPersonWays accepts at most MaxPersonWays {kind, label, value} and nothing
// else, or ciphertext.
func checkPersonWays(raw json.RawMessage) error {
	if isCiphertextString(raw) {
		return nil
	}
	var ways []PersonWay
	if err := strictDecode(raw, &ways); err != nil || IsNull(raw) {
		return errors.New("must be a list of {kind, label, value}")
	}
	if len(ways) > MaxPersonWays {
		return fmt.Errorf("must hold at most %d entries", MaxPersonWays)
	}
	for i, w := range ways {
		switch {
		case !slices.Contains(PersonWayKinds, w.Kind):
			return fmt.Errorf("entry %d: kind must be one of %s", i, strings.Join(PersonWayKinds, ", "))
		case w.Label != "" && !oneLine(w.Label, MaxPersonWayLabel):
			return fmt.Errorf("entry %d: label must be one line of at most %d characters", i, MaxPersonWayLabel)
		case strings.TrimSpace(w.Value) == "" || utf8.RuneCountInString(w.Value) > MaxPersonWayValue:
			return fmt.Errorf("entry %d: value must be 1 to %d characters", i, MaxPersonWayValue)
		}
	}
	return nil
}

// checkPersonDates accepts at most MaxPersonDates {kind, label, date} and nothing
// else, or ciphertext; a day that is no birthday says what it is.
func checkPersonDates(raw json.RawMessage) error {
	if isCiphertextString(raw) {
		return nil
	}
	var dates []PersonDate
	if err := strictDecode(raw, &dates); err != nil || IsNull(raw) {
		return errors.New("must be a list of {kind, label, date}")
	}
	if len(dates) > MaxPersonDates {
		return fmt.Errorf("must hold at most %d entries", MaxPersonDates)
	}
	for i, d := range dates {
		_, _, _, ok := d.Day()
		switch {
		case !slices.Contains(PersonDateKinds, d.Kind):
			return fmt.Errorf("entry %d: kind must be one of %s", i, strings.Join(PersonDateKinds, ", "))
		case (d.Label != "" || d.Kind == "other") && !oneLine(d.Label, MaxPersonWayLabel):
			return fmt.Errorf("entry %d: label must be one line of 1 to %d characters", i, MaxPersonWayLabel)
		case !ok:
			return fmt.Errorf("entry %d: date must be YYYY-MM-DD, or --MM-DD without a year", i)
		}
	}
	return nil
}

// checkPersonDetails accepts at most MaxPersonDetails {label, value} and nothing
// else, or ciphertext.
func checkPersonDetails(raw json.RawMessage) error {
	if isCiphertextString(raw) {
		return nil
	}
	var details []PersonDetail
	if err := strictDecode(raw, &details); err != nil || IsNull(raw) {
		return errors.New("must be a list of {label, value}")
	}
	if len(details) > MaxPersonDetails {
		return fmt.Errorf("must hold at most %d entries", MaxPersonDetails)
	}
	for i, d := range details {
		switch {
		case !oneLine(d.Label, MaxPersonWayLabel):
			return fmt.Errorf("entry %d: label must be one line of 1 to %d characters", i, MaxPersonWayLabel)
		case strings.TrimSpace(d.Value) == "" || utf8.RuneCountInString(d.Value) > MaxPersonWayValue:
			return fmt.Errorf("entry %d: value must be 1 to %d characters", i, MaxPersonWayValue)
		}
	}
	return nil
}

// checkPersonPicture accepts "", a JPEG or WebP data URL in base64 or ciphertext,
// of at most MaxPersonPicture bytes (person-pictures D1). Nothing else may be
// drawn from a person's picture: no SVG, no remote address.
func checkPersonPicture(raw json.RawMessage) error {
	var v string
	if err := json.Unmarshal(raw, &v); err != nil || IsNull(raw) {
		return errors.New("must be a string")
	}
	if v == "" {
		return nil
	}
	if len(v) > MaxPersonPicture {
		return fmt.Errorf("must be at most %d bytes", MaxPersonPicture)
	}
	if e2ee.IsCiphertext(v) {
		return nil
	}
	for _, prefix := range []string{"data:image/jpeg;base64,", "data:image/webp;base64,"} {
		if data, ok := strings.CutPrefix(v, prefix); ok {
			// DecodeString skips line breaks; a picture has none, as the app reads it.
			if _, err := base64.StdEncoding.DecodeString(data); err == nil && data != "" && !strings.ContainsAny(data, "\r\n") {
				return nil
			}
		}
	}
	return errors.New("must be empty, a JPEG or WebP data URL, or ciphertext")
}
