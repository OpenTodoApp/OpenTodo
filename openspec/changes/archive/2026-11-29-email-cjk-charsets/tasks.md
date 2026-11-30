## 1. Specs

- [x] 1.1 Delta for `email-capture`: "Message text in its charset". Verified by `make openspec-validate`.

## 2. Decoder

- [x] 2.1 Old and new decoders compared byte by byte (0x00–0xFF) for every label of the old tables; differences only at 0x80–0x9F of ISO-8859-x and two KOI8-U bytes (design D2). Verified by a throwaway comparison test before the tables were deleted.
- [x] 2.2 `internal/email/text.go` on the `golang.org/x/text/encoding` decoders, with the WHATWG labels checked against `htmlindex`; `charsets_gen.go` and `scripts/email-charsets.py` deleted. Verified by `go test ./internal/email` (`TestParseSingleByteCharsets`, `TestParseCJKCharsets`, `TestCharsetLabelsKept`) and `FuzzParse`.

## 3. Check

- [x] 3.1 `gofmt`, `go vet ./...`, the touched suites, the `v1_surface` test unchanged, `go mod tidy`, `make openspec-validate`, `make docs`, `make docs-check`.
