package sync

import (
	"bytes"
	"encoding/json"
	"fmt"
)

// MaxTimeBlocks caps task.time_blocks (OpenSpec change task-time-blocks, design D1).
const MaxTimeBlocks = 20

// MaxBlockMinutes is the longest time block: one day.
const MaxBlockMinutes = 1440

// checkTimeBlocks accepts an array of at most MaxTimeBlocks objects with exactly
// date (an existing "YYYY-MM-DD"), time ("HH:MM", 00:00-23:59) and minutes (a whole
// number from 1 to MaxBlockMinutes). null is refused: the empty list is [].
func checkTimeBlocks(raw json.RawMessage) error {
	shape := fmt.Errorf(`must be an array of at most %d {"date":"YYYY-MM-DD","time":"HH:MM","minutes":1..%d}`, MaxTimeBlocks, MaxBlockMinutes)
	var list []map[string]json.RawMessage
	if err := json.Unmarshal(raw, &list); err != nil || list == nil || len(list) > MaxTimeBlocks {
		return shape
	}
	for _, b := range list {
		if len(b) != 3 || b["date"] == nil || b["time"] == nil || b["minutes"] == nil {
			return shape
		}
		if checkDate(b["date"]) != nil || IsNull(b["date"]) || checkClock(b["time"]) != nil {
			return shape
		}
		dec := json.NewDecoder(bytes.NewReader(b["minutes"]))
		dec.UseNumber()
		var n json.Number
		if dec.Decode(&n) != nil {
			return shape
		}
		m, err := n.Int64()
		if err != nil || m < 1 || m > MaxBlockMinutes {
			return shape
		}
	}
	return nil
}
