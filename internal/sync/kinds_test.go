package sync

import (
	"encoding/json"
	"fmt"
	"strings"
	"testing"
)

// Every kind has a check: a kind missing from kindChecks would accept any value.
func TestKindChecksCoverEveryKind(t *testing.T) {
	for k := kString; k <= kRepeatMinutes; k++ {
		if _, ok := kindChecks[k]; !ok {
			t.Errorf("kind %d has no entry in kindChecks", k)
		}
		if kindNames[k] == "" {
			t.Errorf("kind %d has no name in kindNames (kindnames.go)", k)
		}
	}
	seen := map[string]bool{}
	for _, n := range kindNames {
		if seen[n] {
			t.Errorf("kind name %q is used twice", n)
		}
		seen[n] = true
	}
}

// TestCheckKindTable pins what each per-kind check accepts and the message it
// refuses with (server-code-structure: checkKind was split into per-kind checks).
func TestCheckKindTable(t *testing.T) {
	cases := []struct {
		name string
		k    kind
		raw  string
		want string // "" accepts; otherwise a substring of the error
	}{
		{"string", kString, `"x"`, ""},
		{"string number", kString, `1`, "must be a string"},
		{"string null", kString, `null`, ""}, // json.Unmarshal leaves "" on null
		{"nullable string null", kNullableString, `null`, ""},
		{"nullable string id", kNullableString, `"t1"`, ""},
		{"nullable string too long", kNullableString, `"` + strings.Repeat("a", MaxIDLen+1) + `"`, "must be null or an id string"},
		{"number", kNumber, `1.5`, ""},
		{"number string", kNumber, `"1"`, "must be a number"},
		{"nullable number null", kNullableNumber, `null`, ""},
		{"nullable number string", kNullableNumber, `"1"`, "must be null or a number"},
		{"bool", kBool, `true`, ""},
		{"bool null", kBool, `null`, "must be a boolean"},
		{"priority", kPriority, `4`, ""},
		{"priority zero", kPriority, `0`, "from 1 (highest) to 4 (lowest)"},
		{"start someday", kStart, `"someday"`, ""},
		{"start date", kStart, `"2026-02-28"`, ""},
		{"start null", kStart, `null`, ""},
		{"start missing date", kStart, `"2026-02-30"`, "that exists"},
		{"start word", kStart, `"later"`, `must be null, "someday" or a date`},
		{"sector none", kSector, `""`, ""},
		{"sector week", kSector, `"2026-W53"`, ""},
		{"sector month", kSector, `"2026-11"`, ""},
		{"sector quarter", kSector, `"2026-Q4"`, ""},
		{"sector week 53 of 2027", kSector, `"2027-W53"`, "time sector"},
		{"sector words", kSector, `"this week"`, "time sector"},
		{"sector null", kSector, `null`, "time sector"},
		{"time blocks empty", kTimeBlocks, `[]`, ""},
		{"time blocks two", kTimeBlocks, `[{"date":"2027-01-11","time":"09:00","minutes":180},{"date":"2027-01-13","time":"23:59","minutes":1440}]`, ""},
		{"time blocks null", kTimeBlocks, `null`, "must be an array"},
		{"time blocks zero minutes", kTimeBlocks, `[{"date":"2027-01-11","time":"09:00","minutes":0}]`, "must be an array"},
		{"time blocks fractional", kTimeBlocks, `[{"date":"2027-01-11","time":"09:00","minutes":1.5}]`, "must be an array"},
		{"time blocks too long", kTimeBlocks, `[{"date":"2027-01-11","time":"09:00","minutes":1441}]`, "must be an array"},
		{"time blocks 24:00", kTimeBlocks, `[{"date":"2027-01-11","time":"24:00","minutes":30}]`, "must be an array"},
		{"time blocks missing date", kTimeBlocks, `[{"date":"2027-02-30","time":"09:00","minutes":30}]`, "must be an array"},
		{"time blocks no time", kTimeBlocks, `[{"date":"2027-01-11","minutes":30}]`, "must be an array"},
		{"time blocks extra member", kTimeBlocks, `[{"date":"2027-01-11","time":"09:00","minutes":30,"tz":"Europe/Rome"}]`, "must be an array"},
		{"time blocks too many", kTimeBlocks, `[` + strings.TrimSuffix(strings.Repeat(`{"date":"2027-01-11","time":"09:00","minutes":30},`, MaxTimeBlocks+1), ",") + `]`, "must be an array"},
		{"time blocks max", kTimeBlocks, `[` + strings.TrimSuffix(strings.Repeat(`{"date":"2027-01-11","time":"09:00","minutes":30},`, MaxTimeBlocks), ",") + `]`, ""},
		{"energy none", kEnergy, `""`, ""},
		{"energy deep", kEnergy, `"deep"`, ""},
		{"energy medium", kEnergy, `"medium"`, ""},
		{"energy low", kEnergy, `"low"`, ""},
		{"energy minimal", kEnergy, `"minimal"`, ""},
		{"energy high", kEnergy, `"high"`, `must be "", "deep", "medium", "low" or "minimal"`},
		{"energy capitalised", kEnergy, `"Deep"`, `must be "", "deep", "medium", "low" or "minimal"`},
		{"energy number", kEnergy, `2`, `must be "", "deep", "medium", "low" or "minimal"`},
		{"energy null", kEnergy, `null`, `must be "", "deep", "medium", "low" or "minimal"`},
		{"focus session zero", kFocusSession, `0`, ""},
		{"focus session three", kFocusSession, `3`, ""},
		{"focus session max", kFocusSession, `99`, ""},
		{"focus session 120", kFocusSession, `120`, "from 0 to 99"},
		{"focus session negative", kFocusSession, `-1`, "from 0 to 99"},
		{"focus session fraction", kFocusSession, `1.5`, "from 0 to 99"},
		{"focus session null", kFocusSession, `null`, "from 0 to 99"},
		{"focus session string", kFocusSession, `"3"`, "from 0 to 99"},
		{"order list", kOrderList, `["t1","t2"]`, ""},
		{"order list empty", kOrderList, `[]`, ""},
		{"order list full", kOrderList, orderListOf(MaxManualOrder), ""},
		{"order list too long", kOrderList, orderListOf(MaxManualOrder + 1), "at most 500 ids"},
		{"order list twice", kOrderList, `["t1","t1"]`, `lists "t1" twice`},
		{"order list empty id", kOrderList, `[""]`, "ids must be 1 to 64 characters"},
		{"order list long id", kOrderList, `["` + strings.Repeat("a", MaxIDLen+1) + `"]`, "ids must be 1 to 64 characters"},
		{"order list null", kOrderList, `null`, "must be an array of task ids"},
		{"order list string", kOrderList, `"t1"`, "must be an array of task ids"},
		{"day part morning", kDayPart, `"morning"`, ""},
		{"day part afternoon", kDayPart, `"afternoon"`, ""},
		{"day part null", kDayPart, `null`, ""},
		{"day part night", kDayPart, `"night"`, `must be null, "morning" or "afternoon"`},
		{"day part evening", kDayPart, `"evening"`, `must be null, "morning" or "afternoon"`},
		{"clock", kClock, `"09:00"`, ""},
		{"clock last minute", kClock, `"23:59"`, ""},
		{"clock short", kClock, `"9:5"`, "between 00:00 and 23:59"},
		{"clock hour 24", kClock, `"24:00"`, "between 00:00 and 23:59"},
		{"clock minute 60", kClock, `"10:60"`, "between 00:00 and 23:59"},
		{"clock null", kClock, `null`, "between 00:00 and 23:59"},
		{"nullable clock null", kNullableClock, `null`, ""},
		{"nullable clock", kNullableClock, `"09:30"`, ""},
		{"nullable clock hour 24", kNullableClock, `"24:00"`, "between 00:00 and 23:59"},
		{"nullable clock with date", kNullableClock, `"2026-11-03T09:00"`, "between 00:00 and 23:59"},
		{"event at null", kEventAt, `null`, ""},
		{"event at date", kEventAt, `"2026-12-31"`, ""},
		{"event at date time", kEventAt, `"2026-12-31T14:00"`, ""},
		{"event at word", kEventAt, `"Thursday"`, "YYYY-MM-DD"},
		{"event at missing day", kEventAt, `"2026-02-30"`, "exists"},
		{"event at hour 24", kEventAt, `"2026-12-31T24:00"`, "exists"},
		{"event at seconds", kEventAt, `"2026-12-31T14:00:00"`, "YYYY-MM-DD"},
		{"weekdays", kWeekdays, `"1,2,3,4,5"`, ""},
		{"weekdays empty", kWeekdays, `""`, ""},
		{"weekdays sunday", kWeekdays, `"7"`, ""},
		{"weekdays eight", kWeekdays, `"1,8"`, "distinct weekdays 1 to 7"},
		{"weekdays zero", kWeekdays, `"0,1"`, "distinct weekdays 1 to 7"},
		{"weekdays twice", kWeekdays, `"1,1"`, "distinct weekdays 1 to 7"},
		{"weekdays spaces", kWeekdays, `"1, 2"`, "distinct weekdays 1 to 7"},
		{"weekdays number", kWeekdays, `12`, "distinct weekdays 1 to 7"},
		{"date", kDate, `"2026-01-01"`, ""},
		{"date null", kDate, `null`, ""},
		{"date missing", kDate, `"2026-13-01"`, "that exists"},
		{"date shape", kDate, `"1/1/2026"`, `must be null or a date "YYYY-MM-DD"`},
		{"due", kDue, `{"date":"2026-01-01"}`, ""},
		{"due time", kDue, `{"date":"2026-01-01","time":"23:59"}`, ""},
		{"due null", kDue, `null`, ""},
		{"due bad date", kDue, `{"date":"2026-02-30"}`, "exists"},
		{"due bad time", kDue, `{"date":"2026-01-01","time":"24:00"}`, "between 00:00 and 23:59"},
		{"due tz without time", kDue, `{"date":"2026-01-01","tz":"Europe/Rome"}`, "tz requires time"},
		{"due tz unknown", kDue, `{"date":"2026-01-01","time":"10:00","tz":"Mars/Base"}`, "known IANA time zone"},
		{"due tz", kDue, `{"date":"2026-01-01","time":"10:00","tz":"Europe/Rome"}`, ""},
		{"string list", kStringList, `["a"]`, ""},
		{"string list null", kStringList, `null`, "must be an array of strings"},
		{"id list", kIDList, `["a","b"]`, ""},
		{"id list twice", kIDList, `["a","a"]`, "twice"},
		{"id list empty id", kIDList, `[""]`, "ids must be 1 to"},
		{"id list null", kIDList, `null`, "must be an array of task ids"},
		{"positive int", kPositiveInt, `3`, ""},
		{"positive int null", kPositiveInt, `null`, ""},
		{"positive int fraction", kPositiveInt, `1.5`, "must be null or an integer from 1"},
		{"recurrence null", kRecurrence, `null`, ""},
		{"recurrence number", kRecurrence, `1`, "must be null or a recurrence rule string"},
		{"id", kID, `"t1"`, ""},
		{"id empty", kID, `""`, "must be an id string"},
		{"reminder kind", kReminderKind, `"deadline"`, ""},
		{"reminder kind other", kReminderKind, `"soon"`, `must be "relative", "absolute", "deadline", "arrive" or "leave"`},
		{"reminder kind arrive", kReminderKind, `"arrive"`, ""},
		{"reminder kind leave", kReminderKind, `"leave"`, ""},
		{"radius", kRadius, `150`, ""},
		{"radius null", kRadius, `null`, ""},
		{"radius small", kRadius, `50`, "from 100 to 5000"},
		{"radius large", kRadius, `5001`, "from 100 to 5000"},
		{"repeat", kRepeatMinutes, `60`, ""},
		{"repeat null", kRepeatMinutes, `null`, ""},
		{"repeat short", kRepeatMinutes, `14`, "from 15 to 1440"},
		{"repeat long", kRepeatMinutes, `1441`, "from 15 to 1440"},
		{"repeat fraction", kRepeatMinutes, `30.5`, "from 15 to 1440"},
		{"offset", kOffsetMinutes, `-30`, ""},
		{"offset null", kOffsetMinutes, `null`, ""},
		{"offset too far", kOffsetMinutes, `99999999`, "must be null or an integer from -"},
		{"instant", kInstant, `1700000000000`, ""},
		{"instant null", kInstant, `null`, ""},
		{"instant zero", kInstant, `0`, "positive unix millisecond"},
		{"location", kLocation, `{"name":"Gym","lat":45.46,"lon":9.19}`, ""},
		{"location null", kLocation, `null`, ""},
		{"location ciphertext", kLocation, `"enc:v1:AAAA"`, ""},
		{"location half coordinate", kLocation, `{"lat":45.46}`, "both"},
		{"location empty", kLocation, `{}`, "needs a name"},
		{"geo", kGeo, `{"lat":45.46,"lon":9.19}`, ""},
		{"geo out of range", kGeo, `{"lat":91,"lon":9}`, "from -90 to 90"},
		{"nullable text", kNullableText, `"x"`, ""},
		{"nullable text null", kNullableText, `null`, ""},
		{"nullable text number", kNullableText, `1`, "must be null or a string"},
		{"doc empty", kDoc, `""`, ""},
		{"doc null", kDoc, `null`, "document envelope"},
		{"doc garbage", kDoc, `"not a doc"`, "document envelope"},
		{"field value null", kFieldValue, `null`, ""},
		{"field value number", kFieldValue, `2`, ""},
		{"field value text", kFieldValue, `"x"`, ""},
		{"field value object", kFieldValue, `{}`, "must be null, a string, a number or a boolean"},
		// Task origin (OpenSpec change task-origin): the "Origin validation" and
		// "Origin lengths and required members" scenarios.
		{"origin null", kOrigin, `null`, ""},
		{"origin ciphertext", kOrigin, `"enc:v1:QUJDREVGR0hJSktM"`, ""},
		{"origin plain string", kOrigin, `"https://a.example"`, "must be null, an object or a ciphertext string"},
		{"origin page", kOrigin, `{"kind":"url","url":"https://example.org/post","title":"Interesting article"}`, ""},
		{"origin issue", kOrigin, `{"kind":"issue","provider":"github","id":"o/r#7","url":"https://github.com/o/r/issues/7"}`, ""},
		{"origin email", kOrigin, `{"kind":"email","id":"<a1@mail.example>"}`, ""},
		{"origin provider shape", kOrigin, `{"kind":"issue","provider":"My Tracker","id":"1"}`, "provider must be"},
		{"origin unsafe url", kOrigin, `{"kind":"url","url":"javascript:alert(1)"}`, "http or https"},
		{"origin unknown kind", kOrigin, `{"kind":"ticket","id":"1"}`, "kind must be one of"},
		{"origin unknown member", kOrigin, `{"kind":"url","url":"https://a.example","favicon":"x"}`, "only kind, provider, id, url and title"},
		{"origin url kind without url", kOrigin, `{"kind":"url","title":"A page"}`, "needs a url"},
		{"origin import without id", kOrigin, `{"kind":"import","provider":"todoist"}`, "needs an id"},
		{"origin long title", kOrigin, `{"kind":"email","id":"1","title":"` + strings.Repeat("t", 600) + `"}`, "title must be at most 500"},
		{"origin long id", kOrigin, `{"kind":"email","id":"` + strings.Repeat("i", 513) + `"}`, "id must be at most 512"},
		{"origin long url", kOrigin, `{"kind":"url","url":"https://a.example/` + strings.Repeat("u", 2048) + `"}`, "at most 2048"},
		// On-drop rule (OpenSpec change rule-boards, design D2).
		{"rule null", kRule, `null`, ""},
		{"rule empty", kRule, `{}`, ""},
		{"rule priority due", kRule, `{"priority":1,"due":"today"}`, ""},
		{"rule labels", kRule, `{"add_labels":["l1"],"remove_labels":["l2"]}`, ""},
		{"rule start someday", kRule, `{"start":"someday"}`, ""},
		{"rule start clear", kRule, `{"start":"clear","due":"clear"}`, ""},
		{"rule next week", kRule, `{"due":"next-week"}`, ""},
		{"rule section", kRule, `{"section":{"project_id":"p1","section_id":"s1"}}`, ""},
		{"rule section none", kRule, `{"section":{"project_id":"p1","section_id":null}}`, ""},
		{"rule state", kRule, `{"state":"complete"}`, ""},
		{"rule reopen", kRule, `{"state":"reopen"}`, ""},
		{"rule unknown key", kRule, `{"colour":"red"}`, "unknown rule key"},
		{"rule priority 5", kRule, `{"priority":5}`, "priority must be from 1"},
		{"rule due friday", kRule, `{"due":"friday"}`, "due must be one of"},
		{"rule due in days", kRule, `{"due":{"in_days":2}}`, ""},
		{"rule due in days too far", kRule, `{"due":{"in_days":400}}`, "due must be one of"},
		{"rule due in days extra", kRule, `{"due":{"in_days":2,"x":1}}`, "due must be one of"},
		{"rule due number", kRule, `{"due":2}`, "due must be one of"},
		{"rule state other", kRule, `{"state":"archive"}`, "state must be one of"},
		{"rule string", kRule, `"priority 1"`, "must be null or an object"},
		{"rule array", kRule, `[]`, "must be null or an object"},
		{"rule label type", kRule, `{"add_labels":"l1"}`, "wrong type"},
		{"rule label empty", kRule, `{"add_labels":[""]}`, "ids must be 1 to"},
		{"rule too many labels", kRule, `{"add_labels":[` + strings.TrimSuffix(strings.Repeat(`"l",`, MaxRuleLabels+1), ",") + `]}`, "at most 32"},
		{"rule section without project", kRule, `{"section":{"section_id":"s1"}}`, "project_id must be"},
		{"rule section extra", kRule, `{"section":{"project_id":"p1","x":1}}`, "only project_id and section_id"},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			err := checkKind(c.k, json.RawMessage(c.raw))
			switch {
			case c.want == "" && err != nil:
				t.Fatalf("checkKind(%s) = %v, want ok", c.raw, err)
			case c.want != "" && (err == nil || !strings.Contains(err.Error(), c.want)):
				t.Fatalf("checkKind(%s) = %v, want an error containing %q", c.raw, err, c.want)
			}
		})
	}
}

// orderListOf is a JSON array of n distinct ids (view-manual-order).
func orderListOf(n int) string {
	ids := make([]string, n)
	for i := range ids {
		ids[i] = fmt.Sprintf("%036d", i)
	}
	b, _ := json.Marshal(ids)
	return string(b)
}
