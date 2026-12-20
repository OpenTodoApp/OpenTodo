package importer

import (
	"archive/zip"
	"bytes"
	"encoding/xml"
	"errors"
	"fmt"
	"io"
	"path"
	"strconv"
	"strings"
)

// A minimal reader of Excel workbooks (.xlsx, Office Open XML), with the
// standard library only (OpenSpec change ticktick-habits-import, design D1). It
// reads cell values as text: shared strings, inline strings and numbers.
// Styles, formulas and merged ranges are not evaluated (a formula cell reads
// as its cached value). The workbook is untrusted input: it is unpacked by
// readArchive under the archive limits, and every sheet is bounded in rows,
// columns and characters per cell.

const (
	// xlsxMaxColumns bounds the columns read per row; a cell further right is
	// ignored, so a sparse "XFD1" cannot allocate a 16,384-wide row.
	xlsxMaxColumns = 64
	// xlsxMaxCell bounds a cell's text, Excel's own limit.
	xlsxMaxCell = 32767
	// xlsxMaxSheets bounds the sheets read from one workbook.
	xlsxMaxSheets = 500
)

// xlsxSheet is one worksheet: its name and its non-empty rows in order.
type xlsxSheet struct {
	Name string
	Rows []xlsxRow
}

// xlsxRow is one row: its 1-based number and its cells from column A.
type xlsxRow struct {
	N     int
	Cells []string
}

// cell is the text of column i (0 for A), "" when absent.
func (r xlsxRow) cell(i int) string {
	if i < 0 || i >= len(r.Cells) {
		return ""
	}
	return r.Cells[i]
}

// isXLSX reports a ZIP that holds an Excel workbook.
func isXLSX(data []byte) bool {
	if !isZip(data) {
		return false
	}
	zr, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
	if err != nil {
		return false
	}
	for _, f := range zr.File {
		if f.Name == "xl/workbook.xml" {
			return true
		}
	}
	return false
}

// readXLSX reads every worksheet of an .xlsx file in workbook order. maxBytes
// is the upload limit: the unpacked workbook stays within the archive limit.
func readXLSX(data []byte, maxBytes int64) ([]xlsxSheet, error) {
	entries, err := readArchive(data, maxBytes)
	if err != nil {
		return nil, err
	}
	files := map[string][]byte{}
	for _, e := range entries {
		files[e.name] = e.data
	}
	wb, ok := files["xl/workbook.xml"]
	if !ok {
		return nil, &FileError{"not an Excel workbook (.xlsx): xl/workbook.xml is missing"}
	}
	type sheetRef struct{ name, rid string }
	var refs []sheetRef
	if err := xmlEach(wb, func(d *xml.Decoder, se xml.StartElement) error {
		if se.Name.Local != "sheet" {
			return nil
		}
		ref := sheetRef{}
		for _, a := range se.Attr {
			switch {
			case a.Name.Local == "name":
				ref.name = a.Value
			case a.Name.Local == "id" && a.Name.Space != "":
				ref.rid = a.Value
			}
		}
		refs = append(refs, ref)
		return nil
	}); err != nil {
		return nil, &FileError{fmt.Sprintf("the workbook cannot be read: %v", err)}
	}
	if len(refs) > xlsxMaxSheets {
		return nil, &FileError{fmt.Sprintf("the workbook has more than %d sheets", xlsxMaxSheets)}
	}
	targets, sharedPath := xlsxRels(files["xl/_rels/workbook.xml.rels"])
	shared, err := xlsxSharedStrings(files[sharedPath])
	if err != nil {
		return nil, &FileError{fmt.Sprintf("the workbook's shared strings cannot be read: %v", err)}
	}
	out := make([]xlsxSheet, 0, len(refs))
	for i, ref := range refs {
		p, ok := targets[ref.rid]
		if !ok {
			p = fmt.Sprintf("xl/worksheets/sheet%d.xml", i+1)
		}
		body, ok := files[p]
		if !ok {
			return nil, &FileError{fmt.Sprintf("sheet %q is missing from the workbook", ref.name)}
		}
		rows, err := xlsxRows(body, shared)
		if err != nil {
			return nil, err
		}
		out = append(out, xlsxSheet{Name: clip(ref.name, 200), Rows: rows})
	}
	return out, nil
}

// xlsxRels maps the workbook's relationship ids to entry paths, and names the
// shared strings part (its usual path when not listed).
func xlsxRels(data []byte) (map[string]string, string) {
	targets := map[string]string{}
	shared := "xl/sharedStrings.xml"
	_ = xmlEach(data, func(d *xml.Decoder, se xml.StartElement) error {
		if se.Name.Local != "Relationship" {
			return nil
		}
		var id, target, typ string
		for _, a := range se.Attr {
			switch a.Name.Local {
			case "Id":
				id = a.Value
			case "Target":
				target = a.Value
			case "Type":
				typ = a.Value
			}
		}
		if target == "" {
			return nil
		}
		p := path.Clean("xl/" + target)
		if abs, ok := strings.CutPrefix(target, "/"); ok {
			p = path.Clean(abs)
		}
		if strings.HasSuffix(typ, "/sharedStrings") {
			shared = p
		}
		targets[id] = p
		return nil
	})
	return targets, shared
}

// xlsxSharedStrings reads the shared string table: each <si> is the text of
// its <t> elements (a rich run's pieces joined), phonetic runs left out.
func xlsxSharedStrings(data []byte) ([]string, error) {
	if data == nil {
		return nil, nil
	}
	var out []string
	err := xmlEach(data, func(d *xml.Decoder, se xml.StartElement) error {
		if se.Name.Local != "si" {
			return nil
		}
		s, err := xlsxText(d, "si")
		if err != nil {
			return err
		}
		out = append(out, s)
		return nil
	})
	return out, err
}

// xlsxText collects the <t> text inside the element named end, which the
// decoder has just entered, skipping phonetic (<rPh>) runs.
func xlsxText(d *xml.Decoder, end string) (string, error) {
	var b strings.Builder
	depth, inT, phonetic := 0, false, 0
	for {
		tok, err := d.Token()
		if err != nil {
			return "", err
		}
		switch t := tok.(type) {
		case xml.StartElement:
			depth++
			switch t.Name.Local {
			case "t":
				inT = true
			case "rPh":
				phonetic++
			}
		case xml.EndElement:
			if depth == 0 && t.Name.Local == end {
				return clip(b.String(), xlsxMaxCell), nil
			}
			depth--
			switch t.Name.Local {
			case "t":
				inT = false
			case "rPh":
				phonetic--
			}
		case xml.CharData:
			if inT && phonetic == 0 && b.Len() <= xlsxMaxCell {
				b.Write(t)
			}
		}
	}
}

// xlsxRows reads a worksheet's rows. A cell is its text: a shared or inline
// string, or the number or other value as written.
func xlsxRows(data []byte, shared []string) ([]xlsxRow, error) {
	var rows []xlsxRow
	next := 1
	err := xmlEach(data, func(d *xml.Decoder, se xml.StartElement) error {
		if se.Name.Local != "row" {
			return nil
		}
		if len(rows) >= MaxRows {
			return ErrTooManyRows
		}
		row := xlsxRow{N: next}
		if n, err := strconv.Atoi(xmlAttr(se, "r")); err == nil && n > 0 {
			row.N = n
		}
		next = row.N + 1
		col := 0
		for {
			tok, err := d.Token()
			if err != nil {
				return err
			}
			if end, ok := tok.(xml.EndElement); ok && end.Name.Local == "row" {
				break
			}
			c, ok := tok.(xml.StartElement)
			if !ok || c.Name.Local != "c" {
				continue
			}
			if ref := xmlAttr(c, "r"); ref != "" {
				if i, ok := xlsxColumn(ref); ok {
					col = i
				}
			}
			v, err := xlsxCell(d, xmlAttr(c, "t"), shared)
			if err != nil {
				return err
			}
			if col < xlsxMaxColumns && v != "" {
				for len(row.Cells) <= col {
					row.Cells = append(row.Cells, "")
				}
				row.Cells[col] = v
			}
			col++
		}
		if len(row.Cells) > 0 {
			rows = append(rows, row)
		}
		return nil
	})
	if errors.Is(err, ErrTooManyRows) {
		return nil, ErrTooManyRows
	}
	if err != nil {
		return nil, &FileError{fmt.Sprintf("a sheet of the workbook cannot be read: %v", err)}
	}
	return rows, nil
}

// xlsxCell reads one <c> element's value (the decoder is inside it).
func xlsxCell(d *xml.Decoder, typ string, shared []string) (string, error) {
	var value, inline string
	depth := 0
	for {
		tok, err := d.Token()
		if err != nil {
			return "", err
		}
		switch t := tok.(type) {
		case xml.StartElement:
			switch t.Name.Local {
			case "v":
				s, err := xlsxCharData(d, "v")
				if err != nil {
					return "", err
				}
				value = s
				continue
			case "is":
				s, err := xlsxText(d, "is")
				if err != nil {
					return "", err
				}
				inline = s
				continue
			}
			depth++
		case xml.EndElement:
			if depth == 0 && t.Name.Local == "c" {
				switch typ {
				case "s":
					i, err := strconv.Atoi(strings.TrimSpace(value))
					if err != nil || i < 0 || i >= len(shared) {
						return "", nil
					}
					return shared[i], nil
				case "inlineStr":
					return inline, nil
				}
				return value, nil
			}
			depth--
		}
	}
}

// xlsxCharData is the text of a simple element up to its end.
func xlsxCharData(d *xml.Decoder, end string) (string, error) {
	var b strings.Builder
	for {
		tok, err := d.Token()
		if err != nil {
			return "", err
		}
		switch t := tok.(type) {
		case xml.CharData:
			if b.Len() <= xlsxMaxCell {
				b.Write(t)
			}
		case xml.EndElement:
			if t.Name.Local == end {
				return clip(b.String(), xlsxMaxCell), nil
			}
		}
	}
}

// xlsxColumn is the 0-based column of a cell reference such as "C12".
func xlsxColumn(ref string) (int, bool) {
	n := 0
	i := 0
	for ; i < len(ref) && i < 4; i++ {
		c := ref[i]
		if c >= 'a' && c <= 'z' {
			c -= 'a' - 'A'
		}
		if c < 'A' || c > 'Z' {
			break
		}
		n = n*26 + int(c-'A'+1)
	}
	if i == 0 {
		return 0, false
	}
	return n - 1, true
}

func xmlAttr(se xml.StartElement, name string) string {
	for _, a := range se.Attr {
		if a.Name.Local == name {
			return a.Value
		}
	}
	return ""
}

// xmlEach calls fn for every start element of data, in document order; fn may
// read further tokens from the decoder (the element's content).
func xmlEach(data []byte, fn func(*xml.Decoder, xml.StartElement) error) error {
	d := xml.NewDecoder(bytes.NewReader(data))
	d.Strict = false
	for {
		tok, err := d.Token()
		if errors.Is(err, io.EOF) {
			return nil
		}
		if err != nil {
			return err
		}
		if se, ok := tok.(xml.StartElement); ok {
			if err := fn(d, se); err != nil {
				return err
			}
		}
	}
}

// clip cuts s to at most n bytes on a rune boundary.
func clip(s string, n int) string {
	if len(s) <= n {
		return s
	}
	for n > 0 && !utf8RuneStart(s[n]) {
		n--
	}
	return s[:n]
}

func utf8RuneStart(b byte) bool { return b&0xC0 != 0x80 }
