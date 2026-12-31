package quickadd

import "strconv"

// countAt reads a count at token i: digits, a count word or phrase (CountWords), or a word for one.
func countAt(tokens []token, i int, v *Vocab) (n, count int, ok bool) {
	t := tok(tokens, i)
	if t == nil {
		return 0, 0, false
	}
	if numRE.MatchString(t.norm) {
		c, _ := strconv.Atoi(t.norm)
		return 1, c, true
	}
	if n, c, ok := lookupAt(tokens, i, v.CountWords); ok && c > 0 {
		return n, c, true
	}
	if one := phraseAt(tokens, i, v.OneWords); one > 0 {
		return one, 1, true
	}
	if c, found := v.CountWords[t.norm]; found && !t.quoted {
		return 1, c, true
	}
	return 0, 0, false
}

// relativeCountAt accepts an omitted one after a relative-date prefix.
func relativeCountAt(tokens []token, i int, v *Vocab) (n, count int, ok bool) {
	if n, count, ok = countAt(tokens, i, v); ok {
		return
	}
	if phraseAt(tokens, i, v.ImplicitOneUnits) > 0 {
		return 0, 1, true
	}
	return 0, 0, false
}
