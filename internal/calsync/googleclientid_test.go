package calsync

import "testing"

func TestGoogleClientIDValid(t *testing.T) {
	for id, want := range map[string]bool{
		"123456789012-abc123def456ghi789jkl0mnopqrstu.apps.googleusercontent.com": true,
		"123-cid.apps.googleusercontent.com":                                      true,
		"":                                                                        false,
		"cid":                                                                     false,
		"GOCSPX-abc":                                                              false,
		`"123-cid.apps.googleusercontent.com"`:                                    false,
		"123-cid.apps.googleusercontent.com/":                                     false,
		"my-project-123456":                                                       false,
	} {
		if got := GoogleClientIDValid(id); got != want {
			t.Errorf("GoogleClientIDValid(%q) = %v, want %v", id, got, want)
		}
	}
}
