package push

import "testing"

func TestPublicSubject(t *testing.T) {
	for subject, want := range map[string]bool{
		"https://todo.example.com":                true,
		"https://github.com/OpenTodoApp/OpenTodo": true,
		"mailto:admin@example.com":                true,
		"https://todo.internal":                   false,
		"https://todo.lan":                        false,
		"https://nas.local":                       false,
		"https://box.home.arpa":                   false,
		"https://todo":                            false,
		"https://192.168.1.10":                    false,
		"https://[fd00::1]":                       false,
		"http://todo.example.com":                 false,
		"":                                        false,
	} {
		if got := publicSubject(subject); got != want {
			t.Errorf("publicSubject(%q) = %v, want %v", subject, got, want)
		}
	}
}

// A server on a private name sends the project's address as its VAPID contact (#3543).
func TestNewUsesDefaultSubjectForAPrivateOrigin(t *testing.T) {
	if s := New(nil, nil, t.TempDir(), Options{Subject: "https://todo.internal"}); s.subject != DefaultSubject {
		t.Errorf("subject = %q, want %q", s.subject, DefaultSubject)
	}
	if s := New(nil, nil, t.TempDir(), Options{Subject: "https://todo.example.com"}); s.subject != "https://todo.example.com" {
		t.Errorf("subject = %q, want the origin", s.subject)
	}
}
