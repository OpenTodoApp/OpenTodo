// Command pair runs two phones of the iCloud proof on this computer, each with
// its own server and data, and a stand-in for iCloud between them. It is for
// trying the real interface: open the two printed addresses in two browsers.
// GET /offline?phone=0&on=1 on the control port cuts a phone off, on=0 connects it.
package main

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"sync/atomic"
	"time"

	"github.com/OpenTodoApp/opentodo/mobile/icloudproof/core"
)

func main() {
	if len(os.Args) != 3 {
		log.Fatal("usage: pair <data dir> <first port>")
	}
	port, err := strconv.Atoi(os.Args[2])
	if err != nil {
		log.Fatal(err)
	}
	ctx := context.Background()
	cloud := core.NewFakeCloud()
	var phones [2]*core.Core
	var offline [2]atomic.Bool
	for i := range phones {
		dir := filepath.Join(os.Args[1], fmt.Sprint("phone", i))
		if err := os.MkdirAll(dir, 0o750); err != nil { // #nosec G703 -- the folder the developer names on the command line
			log.Fatal(err)
		}
		if phones[i], err = core.Start(ctx, dir, port+i, "0.0.0-dev"); err != nil {
			log.Fatal(err)
		}
		go func() {
			pos := 0
			for ; ; time.Sleep(500 * time.Millisecond) {
				if offline[i].Load() {
					continue
				}
				next, err := cloud.Exchange(ctx, phones[i], pos, nil)
				if err != nil {
					log.Printf("phone %d: %v", i, err)
				}
				pos = next
			}
		}()
	}
	http.HandleFunc("/offline", func(w http.ResponseWriter, r *http.Request) {
		i, err := strconv.Atoi(r.FormValue("phone"))
		if err != nil || i < 0 || i >= len(offline) {
			http.Error(w, "phone must be 0 or 1", http.StatusBadRequest)
			return
		}
		offline[i].Store(r.FormValue("on") == "1")
	})
	http.HandleFunc("/status", func(w http.ResponseWriter, _ *http.Request) {
		out := []any{}
		for i, p := range phones {
			s, err := p.Status(ctx)
			out = append(out, map[string]any{"url": fmt.Sprintf("http://localhost:%d", port+i), "session": p.Secret(), "status": s, "error": fmt.Sprint(err)})
		}
		_ = json.NewEncoder(w).Encode(out)
	})
	fmt.Println("control on", port+2)
	control := &http.Server{Addr: fmt.Sprintf("127.0.0.1:%d", port+2), ReadHeaderTimeout: 10 * time.Second}
	log.Fatal(control.ListenAndServe())
}
