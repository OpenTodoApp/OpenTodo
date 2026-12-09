package sync

import "testing"

// TestFormFieldKeysReserved: a field key never shadows what the form route
// reads itself (the requester's name and email, the honeypot and the stamp).
func TestFormFieldKeysReserved(t *testing.T) {
	title := FormField{Key: "subject", Target: "title", Label: "Subject", Required: true}
	if err := ValidateFormFields([]FormField{title}); err != nil {
		t.Fatalf("valid form: %v", err)
	}
	for _, key := range []string{"name", "email", FormHoneypotKey, FormStampKey} {
		f := FormField{Key: key, Target: "description", Label: "Details"}
		if err := ValidateFormFields([]FormField{title, f}); err == nil {
			t.Errorf("key %q accepted", key)
		}
	}
}

// TestCanWriteFormPublishing: what a published form does with a visitor
// (where it sends them, who may embed it, what each request starts with,
// whether they may upload files) is the owner's and admins', like publishing
// the link; editors write the rest.
func TestCanWriteFormPublishing(t *testing.T) {
	for _, field := range []string{"redirect_url", "origins", "presets", "attachments"} {
		if CanWrite(RoleEditor, "form", field) || !CanWrite(RoleAdmin, "form", field) || !CanWrite(RoleOwner, "form", field) {
			t.Errorf("form.%s: editors may write it, or admins may not", field)
		}
	}
	for _, field := range []string{"name", "fields", "confirmation", "position"} {
		if !CanWrite(RoleEditor, "form", field) || CanWrite(RoleViewer, "form", field) {
			t.Errorf("form.%s: editors may not write it, or viewers may", field)
		}
	}
}
