## 1. Specs

- [x] 1.1 Delta for `data-import` "Microsoft To Do attributes and dates": the body read as browsers read HTML, with the shared drop list. Verified by `make openspec-validate`.

## 2. Readers

- [x] 2.1 Goldens from the old code first: `internal/email/markdown_golden_test.go` and `internal/importer/mstodo_html_test.go`, plus a differential run over 200,000 generated inputs. Verified by `go test ./internal/email ./internal/importer`.
- [x] 2.2 `HTMLToMarkdown` and `htmlToText` on the `golang.org/x/net/html` tokenizer with `email.Dropped`; the tag regex, `isLetter`, `tagEnd`, `parseTag`, `skipElement`, the scan loop and the To Do regular expressions deleted. Verified by the goldens, `TestHTMLToMarkdownLinearOnHostileInput` and `FuzzHTMLToMarkdown`.

## 3. Check

- [x] 3.1 `gofmt`, `go vet ./...`, `go test ./...`, the `v1_surface` test unchanged, `go mod tidy`, `make openspec-validate`, `make docs`, `make docs-check`.
