package httpapi

import (
	"bytes"
	"image"
	"image/color"
	"image/jpeg"
	"image/png"
	"net/http"
	"testing"
)

// A request form's look (OpenSpec change desk-form-look, tasks 1.1–1.3).

func testPicture(t *testing.T, format string, w, h int) []byte {
	t.Helper()
	img := image.NewRGBA(image.Rect(0, 0, w, h))
	for x := range w {
		img.Set(x, 0, color.RGBA{R: 200, A: 255})
	}
	var buf bytes.Buffer
	var err error
	if format == "png" {
		err = png.Encode(&buf, img)
	} else {
		err = jpeg.Encode(&buf, img, nil)
	}
	if err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

func (d *deskEnv) putLogo(by *env, body []byte) (int, []byte) {
	by.t.Helper()
	resp, raw := by.raw("PUT", "/api/v1/forms/"+d.form+"/logo", body, "Content-Type", "application/octet-stream")
	return resp.StatusCode, raw
}

func TestFormLookOnThePublicPage(t *testing.T) {
	d := newDeskEnv(t)
	accent := map[string]any{"input": "#c2410c", "light": "#c2410c", "dark": "#f0a070", "on": "#ffffff"}
	d.syncOps(d.alice,
		deskOp("form", d.form, "brand", "Studio Verdi"),
		deskOp("form", d.form, "intro", "We answer within one working day.\nMonday to Friday."),
		deskOp("form", d.form, "accent", accent),
	)
	out, _ := d.load()
	if out["brand"] != "Studio Verdi" || out["intro"] != "We answer within one working day.\nMonday to Friday." || out["logo"] != float64(0) {
		t.Fatalf("look: %v", out)
	}
	if a, _ := out["accent"].(map[string]any); a["input"] != "#c2410c" || a["dark"] != "#f0a070" {
		t.Fatalf("accent: %v", out["accent"])
	}
	// No logo yet: 404.
	resp, raw := d.anon.raw("GET", "/api/v1/forms/"+d.token+"/logo", nil)
	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("logo before upload: %d %s", resp.StatusCode, raw)
	}

	if code, raw := d.putLogo(d.alice, testPicture(t, "jpeg", 1200, 600)); code != http.StatusOK {
		t.Fatalf("upload: %d %s", code, raw)
	}
	out, _ = d.load()
	if v, _ := out["logo"].(float64); v <= 0 {
		t.Fatalf("logo version: %v", out["logo"])
	}
	resp, raw = d.anon.raw("GET", "/api/v1/forms/"+d.token+"/logo", nil)
	if resp.StatusCode != 200 || resp.Header.Get("Content-Type") != "image/png" || resp.Header.Get("X-Content-Type-Options") != "nosniff" {
		t.Fatalf("logo: %d %v", resp.StatusCode, resp.Header)
	}
	cfg, format, err := image.DecodeConfig(bytes.NewReader(raw))
	if err != nil || format != "png" || cfg.Width != formLogoSide || cfg.Height != formLogoSide/2 {
		t.Fatalf("stored logo: %v %s %+v", err, format, cfg)
	}

	// The desk's members see it in the builder, others don't.
	resp, raw = d.bob.raw("GET", "/api/v1/form-logos/"+d.form, nil)
	if resp.StatusCode != 200 || resp.Header.Get("Content-Type") != "image/png" {
		t.Fatalf("member logo: %d %s", resp.StatusCode, raw)
	}
	resp, raw = d.carol.raw("GET", "/api/v1/form-logos/"+d.form, nil)
	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("stranger logo: %d %s", resp.StatusCode, raw)
	}

	// Removed: the field is 0 and the picture is gone.
	resp, out2 := d.alice.do("DELETE", "/api/v1/forms/"+d.form+"/logo", nil)
	d.alice.mustStatus(resp, 204, out2)
	resp, raw = d.anon.raw("GET", "/api/v1/forms/"+d.token+"/logo", nil)
	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("logo after removal: %d %s", resp.StatusCode, raw)
	}
}

func TestFormLogoRefusals(t *testing.T) {
	d := newDeskEnv(t)
	cases := []struct {
		name string
		body []byte
		want int
	}{
		{"svg", []byte(`<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>`), 400},
		{"not a png", append([]byte("\x89PNG\r\n\x1a\n"), bytes.Repeat([]byte{0}, 64)...), 400},
		{"too wide", testPicture(t, "png", 4097, 1), 400},
		{"too large", bytes.Repeat([]byte{1}, formLogoMaxBytes+1), 413},
	}
	for _, c := range cases {
		if code, raw := d.putLogo(d.alice, c.body); code != c.want {
			t.Errorf("%s: %d %s", c.name, code, raw)
		}
	}
	// An editor can't change the look; nobody signed in can't either.
	if code, raw := d.putLogo(d.bob, testPicture(t, "png", 64, 64)); code != http.StatusForbidden {
		t.Errorf("editor upload: %d %s", code, raw)
	}
	if code, raw := d.putLogo(d.anon, testPicture(t, "png", 64, 64)); code != http.StatusUnauthorized {
		t.Errorf("anonymous upload: %d %s", code, raw)
	}
	resp, out := d.bob.do("POST", "/api/v1/sync", map[string]any{"device": "dev-bob", "cursor": 0,
		"ops": []map[string]any{deskOp("form", d.form, "intro", "Bob was here")}})
	d.bob.mustStatus(resp, 200, out)
	if rej, _ := out["rejected"].([]any); len(rej) != 1 {
		t.Fatalf("editor's intro was not rejected: %v", out)
	}
	// Invalid values are refused.
	for field, v := range map[string]any{"brand": "two\nlines", "accent": map[string]any{"input": "red", "light": "#000000", "dark": "#000000", "on": "#ffffff"}} {
		resp, out := d.alice.do("POST", "/api/v1/sync", map[string]any{"device": "dev-desk", "cursor": 0, "ops": []map[string]any{deskOp("form", d.form, field, v)}})
		if resp.StatusCode == 200 {
			if rej, _ := out["rejected"].([]any); len(rej) == 0 {
				t.Errorf("%s accepted: %v", field, out)
			}
		}
	}
}

func TestFormLogoGoneWithTheLink(t *testing.T) {
	d := newDeskEnv(t)
	if code, raw := d.putLogo(d.alice, testPicture(t, "png", 64, 64)); code != 200 {
		t.Fatalf("upload: %d %s", code, raw)
	}
	resp, out := d.alice.do("DELETE", "/api/v1/forms/"+d.form+"/link", nil)
	if resp.StatusCode != 204 && resp.StatusCode != 200 {
		t.Fatalf("revoke: %d %v", resp.StatusCode, out)
	}
	resp, raw := d.anon.raw("GET", "/api/v1/forms/"+d.token+"/logo", nil)
	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("logo after revocation: %d %s", resp.StatusCode, raw)
	}
}
