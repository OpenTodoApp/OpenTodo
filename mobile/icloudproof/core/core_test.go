package core

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"math/rand/v2"
	"net"
	"net/http"
	"testing"
)

func freePort(t *testing.T) int {
	t.Helper()
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer ln.Close()
	return ln.Addr().(*net.TCPAddr).Port
}

type phone struct {
	*Core
	t    *testing.T
	dir  string
	port int
	pos  int
}

func newPhone(t *testing.T) *phone {
	t.Helper()
	p := &phone{t: t, dir: t.TempDir(), port: freePort(t)}
	p.open()
	t.Cleanup(func() { p.Close() })
	return p
}

func (p *phone) open() {
	p.t.Helper()
	c, err := Start(context.Background(), p.dir, p.port, "0.0.0-dev")
	if err != nil {
		p.t.Fatal(err)
	}
	p.Core = c
}

// call uses the server as the web app does: over HTTP, signed in by the cookie.
func (p *phone) call(method, path string, body any) map[string]any {
	p.t.Helper()
	var b io.Reader
	if body != nil {
		raw, _ := json.Marshal(body)
		b = bytes.NewReader(raw)
	}
	base := fmt.Sprintf("http://localhost:%d", p.port)
	req, _ := http.NewRequest(method, base+path, b)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Origin", base)
	req.AddCookie(&http.Cookie{Name: "opentodo_session", Value: p.Secret()})
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		p.t.Fatal(err)
	}
	defer res.Body.Close()
	raw, _ := io.ReadAll(res.Body)
	if res.StatusCode >= 300 {
		p.t.Fatalf("%s %s: %d %s", method, path, res.StatusCode, raw)
	}
	var out map[string]any
	_ = json.Unmarshal(raw, &out)
	return out
}

func (p *phone) print() string {
	p.t.Helper()
	s, err := p.Status(context.Background())
	if err != nil {
		p.t.Fatal(err)
	}
	if len(s.Refused) > 0 || s.Unknown > 0 {
		p.t.Fatalf("refused %v, unknown %d", s.Refused, s.Unknown)
	}
	return s.Print
}

func settle(t *testing.T, cloud *FakeCloud, phones ...*phone) {
	t.Helper()
	for range 3 {
		for _, p := range phones {
			var err error
			if p.pos, err = cloud.Exchange(context.Background(), p.Core, p.pos, nil); err != nil {
				t.Fatal(err)
			}
		}
	}
	for _, p := range phones[1:] {
		if a, b := phones[0].print(), p.print(); a != b {
			t.Fatalf("the devices differ: %s and %s", a, b)
		}
	}
}

// Two phones that edit the same tasks through their own servers, exchange at
// random moments with saves lost on the way and restart now and then, end up
// with the same data; so does one that joins last.
func TestPhonesConverge(t *testing.T) {
	ctx := context.Background()
	for seed := uint64(1); seed <= 4; seed++ {
		r := rand.New(rand.NewPCG(seed, 1))
		cloud := NewFakeCloud()
		a, b := newPhone(t), newPhone(t)
		for i := range 8 {
			a.call("POST", "/api/v1/tasks", map[string]any{"title": fmt.Sprintf("Task %d", i)})
		}
		pr := b.call("POST", "/api/v1/projects", map[string]any{"name": "Home"})["id"]
		settle(t, cloud, a, b)
		var tasks []string
		for _, x := range list(a) {
			tasks = append(tasks, x["id"].(string))
		}
		if len(tasks) != 8 {
			t.Fatalf("%d tasks", len(tasks))
		}
		for i := range 120 {
			p := []*phone{a, b}[r.IntN(2)]
			id := tasks[r.IntN(len(tasks))]
			switch r.IntN(8) {
			case 0, 1:
				p.call("PATCH", "/api/v1/tasks/"+id, map[string]any{"title": fmt.Sprintf("Edit %d", i)})
			case 2:
				p.call("PATCH", "/api/v1/tasks/"+id, map[string]any{"priority": 1 + r.IntN(4)})
			case 3:
				p.call("PATCH", "/api/v1/tasks/"+id, map[string]any{"project_id": pr})
			case 4:
				p.call("PATCH", "/api/v1/tasks/"+id, map[string]any{"description": fmt.Sprintf("Note %d", i)})
			case 5:
				p.call("POST", "/api/v1/tasks", map[string]any{"title": fmt.Sprintf("New %d", i)})
			case 6:
				var err error
				if p.pos, err = cloud.Exchange(ctx, p.Core, p.pos, func() bool { return r.IntN(3) == 0 }); err != nil {
					t.Fatal(err)
				}
			case 7:
				if r.IntN(4) == 0 {
					p.Close()
					p.open()
				}
			}
		}
		c := newPhone(t)
		settle(t, cloud, a, b, c)
		if cloud.Conflicts == 0 {
			t.Error("no conflict happened: the test proves less than it says")
		}
		t.Logf("seed %d: %d tasks, %d conflicts, print %s", seed, len(list(c)), cloud.Conflicts, c.print())
	}
}

func list(p *phone) []map[string]any {
	p.t.Helper()
	raw, _ := json.Marshal(p.call("GET", "/api/v1/tasks?limit=500", nil))
	var out map[string]json.RawMessage
	_ = json.Unmarshal(raw, &out)
	for _, k := range []string{"items", "tasks", "data"} {
		if v, ok := out[k]; ok {
			var l []map[string]any
			_ = json.Unmarshal(v, &l)
			return l
		}
	}
	p.t.Fatalf("no list in %s", raw)
	return nil
}

// A field only a newer app knows survives a round through this one.
func TestUnknownFieldIsKept(t *testing.T) {
	ctx := context.Background()
	cloud := NewFakeCloud()
	a := newPhone(t)
	id := a.call("POST", "/api/v1/tasks", map[string]any{"title": "Milk"})["id"].(string)
	settle(t, cloud, a, a)
	name := "task." + id
	r := cloud.recs[name]
	r.Cells["from_the_future"] = Cell{Value: json.RawMessage(`{"x":1}`), TS: r.Cells["title"].TS + 1, Device: "new"}
	if _, err := cloud.saveRecord(r); err != nil {
		t.Fatal(err)
	}
	pos, err := cloud.Exchange(ctx, a.Core, a.pos, nil)
	if err != nil {
		t.Fatal(err)
	}
	a.pos = pos
	a.call("PATCH", "/api/v1/tasks/"+id, map[string]any{"title": "Oat milk"})
	if _, err := cloud.Exchange(ctx, a.Core, a.pos, nil); err != nil {
		t.Fatal(err)
	}
	got := cloud.recs[name].Cells
	if string(got["title"].Value) != `"Oat milk"` || string(got["from_the_future"].Value) != `{"x":1}` {
		t.Fatalf("got %v", got)
	}
}

// After iCloud lost one record, or everything, both phones fill it again and a
// phone that joins afterwards gets the same data.
func TestLostCloudIsFilledAgain(t *testing.T) {
	ctx := context.Background()
	cloud := NewFakeCloud()
	a, b := newPhone(t), newPhone(t)
	id := a.call("POST", "/api/v1/tasks", map[string]any{"title": "Milk"})["id"].(string)
	b.call("POST", "/api/v1/tasks", map[string]any{"title": "Bread"})
	settle(t, cloud, a, b)

	delete(cloud.recs, "task."+id)
	if err := a.ForgetOne(ctx, "task."+id); err != nil {
		t.Fatal(err)
	}
	settle(t, cloud, a, b)
	if _, ok := cloud.recs["task."+id]; !ok {
		t.Fatal("the lost record did not go out again")
	}

	cloud = NewFakeCloud()
	for _, p := range []*phone{a, b} {
		p.pos = 0
		if err := p.Forget(ctx); err != nil {
			t.Fatal(err)
		}
	}
	c := newPhone(t)
	settle(t, cloud, a, b, c)
	if n := len(list(c)); n != 2 {
		t.Fatalf("the new phone has %d tasks, not 2", n)
	}
}

// Listen brings the server back after its socket went away.
func TestListenAgain(t *testing.T) {
	a := newPhone(t)
	a.srv.Close()
	if err := a.Listen(); err != nil {
		t.Fatal(err)
	}
	a.call("GET", "/api/v1/tasks", nil)
}
