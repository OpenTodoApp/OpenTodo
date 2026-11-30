package httpapi

import (
	"encoding/json"
	"go/ast"
	"go/importer"
	"go/parser"
	gotoken "go/token"
	"go/types"
	"reflect"
	"testing"
)

// The heuristics behind the description's required members, nullable keys,
// maps and owner switches, on small sources of their own.

func TestMergeShapes(t *testing.T) {
	for _, c := range []struct {
		name   string
		shapes []fieldSet
		want   fieldSet
	}{
		{"in every answer", []fieldSet{{"a": "string"}, {"a": "string"}}, fieldSet{"a": "string"}},
		{"in one answer only", []fieldSet{{"a": "string"}, {"b": "number"}}, fieldSet{"a": "string?", "b": "number?"}},
		{"marked in one", []fieldSet{{"a": "string"}, {"a": "string?"}}, fieldSet{"a": "string?"}},
		{"child of an optional parent", []fieldSet{{"u": "object", "u.id": "string"}, {"x": "number"}},
			fieldSet{"u": "object?", "u.id": "string", "x": "number?"}},
		{"child missing where the parent is", []fieldSet{{"u": "object", "u.id": "string"}, {"u": "object"}},
			fieldSet{"u": "object", "u.id": "string?"}},
	} {
		if got := mergeShapes(c.shapes); !reflect.DeepEqual(got, c.want) {
			t.Errorf("%s: %v, want %v", c.name, got, c.want)
		}
	}
}

func TestLostRequired(t *testing.T) {
	doc := func(required string) []byte {
		return []byte(`{"paths":{"/x":{"get":{"responses":{"200":{"content":{"application/json":{"schema":` +
			`{"properties":{"a":{"type":"string"},"b":{"type":"string"}},"required":` + required + `}}}}}}}}}`)
	}
	if lost := lostRequired(doc(`["a","b"]`), doc(`["a","b","c"]`)); len(lost) != 0 {
		t.Errorf("a new required member is not a loss: %v", lost)
	}
	if lost := lostRequired(doc(`["a","b"]`), doc(`["a"]`)); !reflect.DeepEqual(lost, []string{"GET /x 200 › b"}) {
		t.Errorf("lost: %v", lost)
	}
}

// staticSnippet type-checks one source file as a route package.
func staticSnippet(t *testing.T, src string) []*staticPkg {
	t.Helper()
	fset := gotoken.NewFileSet()
	f, err := parser.ParseFile(fset, "snippet.go", src, 0)
	if err != nil {
		t.Fatal(err)
	}
	p := &staticPkg{fset: fset, files: []*ast.File{f}, decls: map[*types.Func]*ast.FuncDecl{},
		info: &types.Info{Types: map[ast.Expr]types.TypeAndValue{}, Defs: map[*ast.Ident]types.Object{}, Uses: map[*ast.Ident]types.Object{}}}
	if p.pkg, err = (&types.Config{Importer: importer.Default()}).Check("snippet", fset, p.files, p.info); err != nil {
		t.Fatal(err)
	}
	for _, d := range f.Decls {
		if fd, ok := d.(*ast.FuncDecl); ok {
			p.decls[p.info.Defs[fd.Name].(*types.Func)] = fd
		}
	}
	return []*staticPkg{p}
}

const snippetRoutes = `package snippet

type routes struct{}
func (routes) handle(pattern string, policy int, h func()) {}
func writeJSON(w any, status int, v any) {}

type Base struct{ Note string ` + "`json:\"note\"`" + ` }
type Item struct {
	ID    string ` + "`json:\"id\"`" + `
	Tag   string ` + "`json:\"tag,omitempty\"`" + `
	Seen  *int   ` + "`json:\"seen\"`" + `
	Names map[string]int ` + "`json:\"names\"`" + `
	*Base
}

type switchRoute struct {
	field string
	more  func() map[string]any
}
type server struct{}
func (s *server) switchRoutes(mux routes, path string, rt switchRoute) {}
func (s *server) extra() map[string]any {
	body := map[string]any{"url": "x"}
	if true {
		body["secure"] = true
	}
	return body
}

func register(s *server, mux routes) {
	mux.handle("GET /item", 0, func() { writeJSON(nil, 200, Item{}) })
	mux.handle("GET /fixed", 0, func() {
		out := map[string]any{"by": nil, "always": 1}
		out["always"] = 2
		if true {
			out["by"] = "env"
		}
		writeJSON(nil, 200, out)
	})
	s.switchRoutes(mux, "/settings/x", switchRoute{more: s.extra})
}
`

func TestStaticShapes(t *testing.T) {
	routes := staticRoutes(staticSnippet(t, snippetRoutes))
	for _, c := range []struct {
		route string
		want  fieldSet
	}{
		// omitempty and a nil embedded pointer's fields may be absent; a
		// pointer without omitempty is sent as null; a map has its values.
		{"GET /item", fieldSet{"id": "string", "tag": "string?", "seen": "number|null", "names": "object", "names{}": "number", "note": "string?"}},
		// A key set to nil, then to a value, is nullable; a key of the
		// literal stays required when it is set again conditionally.
		{"GET /fixed", fieldSet{"by": "string|null", "always": "number"}},
		// An owner switch: its value plus what more answers, conditional keys optional.
		{"GET /settings/x", fieldSet{"enabled": "boolean", "url": "string", "secure": "boolean?"}},
	} {
		r := routes[c.route]
		if r == nil {
			t.Fatalf("%s not found", c.route)
		}
		if got := mergeShapes(r.shapes); !reflect.DeepEqual(got, c.want) {
			t.Errorf("%s: %v, want %v", c.route, got, c.want)
		}
	}
	put := routes["PUT /settings/x"]
	if put == nil || !reflect.DeepEqual(put.request, fieldSet{"enabled": "boolean"}) || put.body != "required" {
		t.Errorf("PUT /settings/x: %+v", put)
	}
	// The v1 surface's types stay as the legacy pass records them.
	if got := routes["GET /fixed"].response["by"]; got != "string" {
		t.Errorf("GET /fixed by in the surface: %q", got)
	}
}

func TestBuildBodyMaps(t *testing.T) {
	got, _ := buildBody(map[string]any{"m": "object|null", "m{}": "string", "n": "object", "n{}": "any"})
	raw, _ := json.Marshal(got)
	want := `{"properties":{"m":{"additionalProperties":{"type":"string"},"type":["object","null"]},"n":{"additionalProperties":true,"type":"object"}},"required":["m","n"],"type":"object"}`
	if string(raw) != want {
		t.Errorf("buildBody: %s\nwant %s", raw, want)
	}
}
