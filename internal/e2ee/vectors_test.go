package e2ee

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/hkdf"
	"crypto/pbkdf2"
	"crypto/sha256"
	"encoding/base32"
	"encoding/base64"
	"encoding/binary"
	"encoding/hex"
	"encoding/json"
	"flag"
	"os"
	"strings"
	"testing"
)

// The known-answer vectors in web/src/lib/e2ee.vectors.json are produced by this
// independent Go implementation of the format (Go's standard library, plus
// RFC 3394 key wrap below) and checked by both test suites: `go test` verifies
// the file, web/src/lib/crypto.test.ts verifies that the browser code produces
// and opens exactly the same bytes. Regenerate with:
//
//	go test ./internal/e2ee -run TestVectors -update
var update = flag.Bool("update", false, "rewrite the shared e2ee vectors")

const vectorsFile = "../../web/src/lib/e2ee.vectors.json"

type vectors struct {
	Comment string `json:"comment"`
	Content []struct {
		Key       string `json:"key"`
		Nonce     string `json:"nonce"`
		Entity    string `json:"entity"`
		EntityID  string `json:"entityId"`
		Field     string `json:"field"`
		Plaintext string `json:"plaintext"`
		Value     string `json:"value"`
	} `json:"content"`
	// ContentV2 are v2 envelopes (OpenSpec change e2ee-rollback, design D1): the
	// stamp is the timestamp of the op that carries the value.
	ContentV2 []contentV2 `json:"contentV2"`
	// Refused are values a device must not accept when they arrive in an op
	// with timestamp ts: "mismatch" (authentic, but sealed for another
	// timestamp), "decrypt" (not authentic here) or "malformed" (not a v2
	// envelope the server or a device accepts; e2ee.Stamp reports !ok).
	Refused    []refusedV2 `json:"refusedV2"`
	Passphrase struct {
		Passphrase string `json:"passphrase"`
		Salt       string `json:"salt"`
		Iterations int    `json:"iterations"`
		AccountKey string `json:"accountKey"`
		Wrapped    string `json:"wrapped"`
	} `json:"passphrase"`
	Recovery struct {
		Raw        string `json:"raw"`
		Text       string `json:"text"`
		AccountKey string `json:"accountKey"`
		Wrapped    string `json:"wrapped"`
	} `json:"recovery"`
	// RecordSeal are key record seals (e2ee-rollback, design D9): "valid" ones
	// open under key with enabledAt; the others must not open.
	RecordSeal []recordSealVector `json:"recordSeal"`
	// File is an attachment envelope (OpenSpec attachments, design D8), with a
	// small chunk size so the vector has several chunks.
	File struct {
		Key       string `json:"key"`
		ID        string `json:"id"`
		Prefix    string `json:"prefix"`
		ChunkSize int    `json:"chunkSize"`
		Plaintext string `json:"plaintext"`
		Envelope  string `json:"envelope"`
	} `json:"file"`
}

// sealFile is the OTAT1 attachment envelope: header, then each chunk sealed with
// nonce = prefix || index (3 bytes) || final flag, AAD = "attachment\0"+id+"\0" || header.
func sealFile(key, prefix []byte, id string, chunkSize int, plaintext []byte) []byte {
	blk, _ := aes.NewCipher(key)
	gcm, _ := cipher.NewGCM(blk)
	header := append([]byte("OTAT1"), 0, 0, 0, 0)
	binary.BigEndian.PutUint32(header[5:], uint32(chunkSize))
	header = append(header, prefix...)
	aad := append([]byte("attachment\x00"+id+"\x00"), header...)
	out := append([]byte(nil), header...)
	for i := 0; ; i++ {
		end := min((i+1)*chunkSize, len(plaintext))
		final := end == len(plaintext)
		nonce := append(append([]byte(nil), prefix...), byte(i>>16), byte(i>>8), byte(i), 0)
		if final {
			nonce[11] = 1
		}
		out = gcm.Seal(out, nonce, plaintext[i*chunkSize:end], aad)
		if final {
			return out
		}
	}
}

// aesKeyWrap is RFC 3394 key wrap with the default IV.
func aesKeyWrap(kek, key []byte) []byte {
	b, err := aes.NewCipher(kek)
	if err != nil {
		panic(err)
	}
	n := len(key) / 8
	a := []byte{0xA6, 0xA6, 0xA6, 0xA6, 0xA6, 0xA6, 0xA6, 0xA6}
	r := make([][]byte, n)
	for i := range r {
		r[i] = append([]byte(nil), key[i*8:(i+1)*8]...)
	}
	buf := make([]byte, 16)
	for j := range 6 {
		for i := range n {
			copy(buf, a)
			copy(buf[8:], r[i])
			b.Encrypt(buf, buf)
			t := uint64(n*j + i + 1)
			binary.BigEndian.PutUint64(a, binary.BigEndian.Uint64(buf[:8])^t)
			copy(r[i], buf[8:])
		}
	}
	out := append([]byte(nil), a...)
	for _, x := range r {
		out = append(out, x...)
	}
	return out
}

type contentV2 struct {
	Key       string `json:"key"`
	Nonce     string `json:"nonce"`
	Stamp     int64  `json:"stamp"`
	Entity    string `json:"entity"`
	EntityID  string `json:"entityId"`
	Field     string `json:"field"`
	Plaintext string `json:"plaintext"`
	Value     string `json:"value"`
}

type refusedV2 struct {
	Name     string `json:"name"`
	Key      string `json:"key"`
	Entity   string `json:"entity"`
	EntityID string `json:"entityId"`
	Field    string `json:"field"`
	TS       int64  `json:"ts"`
	Value    string `json:"value"`
	Reason   string `json:"reason"`
}

type recordSealVector struct {
	Name      string    `json:"name"`
	Key       string    `json:"key"`
	Record    KeyRecord `json:"record"`
	EnabledAt int64     `json:"enabledAt"`
	Valid     bool      `json:"valid"`
}

// sealRecord is the key record's seal: a GCM tag over an empty plaintext, the
// additional data a label and the record's numbers and raw wraps.
func sealRecord(key, nonce []byte, r KeyRecord, enabledAt uint64) string {
	blk, _ := aes.NewCipher(key)
	gcm, _ := cipher.NewGCM(blk)
	aad := []byte("opentodo/e2ee/record/v1\x00")
	for _, n := range []uint64{enabledAt, uint64(r.Version), uint64(r.KDF), uint64(r.Iterations)} {
		aad = binary.BigEndian.AppendUint64(aad, n)
	}
	for _, f := range []string{r.Salt, r.WrappedByPassphrase, r.WrappedByRecovery} {
		b, _ := base64.RawURLEncoding.DecodeString(f)
		aad = append(aad, b...)
	}
	body := binary.BigEndian.AppendUint64(nil, enabledAt)
	body = append(body, nonce...)
	return base64.RawURLEncoding.EncodeToString(gcm.Seal(body, nonce, nil, aad))
}

// v2AAD is the v2 additional data: a version label, the binding, then the stamp.
func v2AAD(entity, id, field string, stamp uint64) []byte {
	aad := []byte("opentodo/e2ee/v2\x00" + entity + "\x00" + id + "\x00" + field + "\x00")
	return binary.BigEndian.AppendUint64(aad, stamp)
}

// sealV2 seals with any stamp, even one outside the accepted range, so the
// refusal vectors can be made.
func sealV2(key, nonce []byte, stamp uint64, entity, id, field, plaintext string) string {
	blk, _ := aes.NewCipher(key)
	gcm, _ := cipher.NewGCM(blk)
	body := binary.BigEndian.AppendUint64(nil, stamp)
	body = append(body, nonce...)
	body = gcm.Seal(body, nonce, []byte(plaintext), v2AAD(entity, id, field, stamp))
	return PrefixV2 + base64.RawURLEncoding.EncodeToString(body)
}

func seq(start byte, n int) []byte {
	b := make([]byte, n)
	for i := range b {
		b[i] = start + byte(i)
	}
	return b
}

func sealValue(key, nonce []byte, entity, id, field, plaintext string) string {
	blk, _ := aes.NewCipher(key)
	gcm, _ := cipher.NewGCM(blk)
	aad := []byte(entity + "\x00" + id + "\x00" + field)
	ct := gcm.Seal(nil, nonce, []byte(plaintext), aad)
	return PrefixV1 + base64.RawURLEncoding.EncodeToString(append(append([]byte(nil), nonce...), ct...))
}

func recoveryText(raw []byte) string {
	enc := base32.StdEncoding.WithPadding(base32.NoPadding)
	sum := sha256.Sum256(raw)
	text := enc.EncodeToString(raw) + enc.EncodeToString(sum[:3])[:4]
	var groups []string
	for i := 0; i < len(text); i += 4 {
		groups = append(groups, text[i:i+4])
	}
	return strings.Join(groups, "-")
}

func generate(t *testing.T) vectors {
	var v vectors
	v.Comment = "Generated by internal/e2ee/vectors_test.go (Go standard library); verified by crypto.test.ts. Hex unless noted; value/wrapped are the wire format."
	key := seq(0x00, 32)
	for _, c := range []struct {
		nonce                 byte
		entity, id, field, pt string
	}{
		{0xa0, "task", "t1", "title", "Dentist"},
		{0xb0, "task", "6b9f2c1e-3d4a-4f8b-9c2d-1e3f4a5b6c7d", "description", "Ask about the crown — café, \U0001F9B7"},
		{0xc0, "label", "l1", "name", ""},
		// A custom field string value (OpenSpec custom-fields, design D4).
		{0xe0, "task", "t1", "fields.f1", "Acme"},
	} {
		nonce := seq(c.nonce, 12)
		v.Content = append(v.Content, struct {
			Key       string `json:"key"`
			Nonce     string `json:"nonce"`
			Entity    string `json:"entity"`
			EntityID  string `json:"entityId"`
			Field     string `json:"field"`
			Plaintext string `json:"plaintext"`
			Value     string `json:"value"`
		}{hex.EncodeToString(key), hex.EncodeToString(nonce), c.entity, c.id, c.field, c.pt, sealValue(key, nonce, c.entity, c.id, c.field, c.pt)})
	}
	for _, c := range []struct {
		nonce                 byte
		stamp                 int64
		entity, id, field, pt string
	}{
		{0x50, 1, "task", "t1", "title", "Dentist"},
		{0x60, 1764000000000, "task", "6b9f2c1e-3d4a-4f8b-9c2d-1e3f4a5b6c7d", "description", "Ask about the crown — café, \U0001F9B7"},
		{0x70, MaxStamp, "label", "l1", "name", ""},
		{0x90, 1764000000123, "task", "t1", "fields.f1", "Acme"},
	} {
		nonce := seq(c.nonce, 12)
		v.ContentV2 = append(v.ContentV2, contentV2{hex.EncodeToString(key), hex.EncodeToString(nonce), c.stamp, c.entity, c.id, c.field, c.pt,
			sealV2(key, nonce, uint64(c.stamp), c.entity, c.id, c.field, c.pt)})
	}
	{
		const ts = 1764000000000
		k := hex.EncodeToString(key)
		good := sealV2(key, seq(0x30, 12), ts, "task", "t1", "title", "Last month's title")
		body, _ := base64.RawURLEncoding.DecodeString(good[len(PrefixV2):])
		restamped := append([]byte(nil), body...)
		binary.BigEndian.PutUint64(restamped, ts+86400000)
		v1 := sealValue(key, seq(0x31, 12), "task", "t1", "title", "Dentist")
		short := binary.BigEndian.AppendUint64(nil, ts)
		short = append(short, seq(0x32, 20)...)
		rAt := func(name, entity, id string, tsIn int64, field, value, reason string) {
			v.Refused = append(v.Refused, refusedV2{name, k, entity, id, field, tsIn, value, reason})
		}
		r := func(name string, tsIn int64, field, value, reason string) {
			rAt(name, "task", "t1", tsIn, field, value, reason)
		}
		// 37 bytes: the last base64url character carries 4 unused bits, which a
		// strict decoder requires to be zero.
		shortPt := sealV2(key, seq(0x35, 12), ts, "task", "t1", "title", "x")
		const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"
		last := strings.IndexByte(alphabet, shortPt[len(shortPt)-1])
		nonCanonical := shortPt[:len(shortPt)-1] + string(alphabet[last^1])
		// The rollback itself: an authentic older value inside a newer op.
		r("replayed under a later timestamp", ts+86400000, "title", good, "mismatch")
		r("replayed under an earlier timestamp", ts-1, "title", good, "mismatch")
		r("stamp in the header changed to match", ts+86400000, "title", PrefixV2+base64.RawURLEncoding.EncodeToString(restamped), "decrypt")
		r("moved to another field", ts, "description", good, "decrypt")
		r("v2 body labelled v1", ts, "title", PrefixV1+good[len(PrefixV2):], "decrypt")
		r("v1 body labelled v2", ts, "title", PrefixV2+v1[len(PrefixV1):], "malformed")
		r("stamp zero", 1, "title", sealV2(key, seq(0x33, 12), 0, "task", "t1", "title", "x"), "malformed")
		r("stamp beyond 2^53-1", ts, "title", sealV2(key, seq(0x34, 12), MaxStamp+1, "task", "t1", "title", "x"), "malformed")
		r("too short for stamp, nonce and tag", ts, "title", PrefixV2+base64.RawURLEncoding.EncodeToString(short), "malformed")
		r("padded base64", ts, "title", good+"=", "malformed")
		r("non-canonical base64 (trailing bits set)", ts, "title", nonCanonical, "malformed")
		rAt("moved to another task", "task", "t2", ts, "title", good, "decrypt")
		rAt("moved to another entity type", "note", "t1", ts, "title", good, "decrypt")
	}
	dek := seq(0x40, 32)
	v.Passphrase.Passphrase = "correct horse battery staple"
	salt := seq(0x10, 16)
	v.Passphrase.Salt = hex.EncodeToString(salt)
	v.Passphrase.Iterations = 1000
	v.Passphrase.AccountKey = hex.EncodeToString(dek)
	kek, err := pbkdf2.Key(sha256.New, v.Passphrase.Passphrase, salt, v.Passphrase.Iterations, 32)
	if err != nil {
		t.Fatal(err)
	}
	v.Passphrase.Wrapped = base64.RawURLEncoding.EncodeToString(aesKeyWrap(kek, dek))
	raw := seq(0x80, 32)
	v.Recovery.Raw = hex.EncodeToString(raw)
	v.Recovery.Text = recoveryText(raw)
	v.Recovery.AccountKey = hex.EncodeToString(dek)
	rkek, err := hkdf.Key(sha256.New, raw, make([]byte, 32), "opentodo/e2ee/recovery-kek/v1", 32)
	if err != nil {
		t.Fatal(err)
	}
	v.Recovery.Wrapped = base64.RawURLEncoding.EncodeToString(aesKeyWrap(rkek, dek))
	{
		const at = 1764000000000
		b := base64.RawURLEncoding.EncodeToString
		rec := KeyRecord{Version: 3, KDF: KDFPBKDF2SHA256, Salt: b(seq(0x10, 16)), Iterations: 600000,
			WrappedByPassphrase: b(seq(0x20, 40)), WrappedByRecovery: b(seq(0x50, 40)), CreatedAt: at}
		k := hex.EncodeToString(key)
		add := func(name string, r KeyRecord, valid bool) {
			v.RecordSeal = append(v.RecordSeal, recordSealVector{name, k, r, at, valid})
		}
		good := rec
		good.Seal = sealRecord(key, seq(0x60, 12), rec, at)
		add("sealed", good, true)
		first := rec
		first.Version = 1
		first.Seal = sealRecord(key, seq(0x61, 12), first, at)
		add("first version", first, true)
		// The rollback D9 defends against: an older record under newer numbers.
		relabelled := first
		relabelled.Version = 3
		add("older record relabelled with a newer version", relabelled, false)
		olderWrap := good
		olderWrap.WrappedByPassphrase = b(seq(0x21, 40))
		add("older passphrase wrap under the same seal", olderWrap, false)
		salt := good
		salt.Salt = b(seq(0x11, 16))
		add("salt changed", salt, false)
		iters := good
		iters.Iterations = 1000000
		add("iterations changed", iters, false)
		body, _ := base64.RawURLEncoding.DecodeString(good.Seal)
		body[7]++
		later := good
		later.Seal = b(body)
		add("enabledAt changed", later, false)
		other := rec
		other.Seal = sealRecord(seq(0x40, 32), seq(0x62, 12), rec, at)
		add("sealed under another account key", other, false)
		add("no seal", rec, false)
	}
	v.File.Key = hex.EncodeToString(key)
	v.File.ID = "a1"
	v.File.Prefix = hex.EncodeToString(seq(0xd0, 8))
	v.File.ChunkSize = 16
	v.File.Plaintext = "The quick brown fox jumps over the lazy dog"
	v.File.Envelope = hex.EncodeToString(sealFile(key, seq(0xd0, 8), v.File.ID, v.File.ChunkSize, []byte(v.File.Plaintext)))
	return v
}

func TestVectors(t *testing.T) {
	want := generate(t)
	if *update {
		b, _ := json.MarshalIndent(want, "", "  ")
		if err := os.WriteFile(vectorsFile, append(b, '\n'), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	raw, err := os.ReadFile(vectorsFile)
	if err != nil {
		t.Fatalf("read vectors (run with -update to create): %v", err)
	}
	var got vectors
	if err := json.Unmarshal(raw, &got); err != nil {
		t.Fatal(err)
	}
	a, _ := json.Marshal(got)
	b, _ := json.Marshal(want)
	if string(a) != string(b) {
		t.Fatalf("vectors file differs from the Go implementation; regenerate with -update")
	}
	// RFC 3394 section 4.6 (256-bit KEK, 256-bit key) checks the wrap helper itself.
	kek, _ := hex.DecodeString("000102030405060708090A0B0C0D0E0F101112131415161718191A1B1C1D1E1F")
	key, _ := hex.DecodeString("00112233445566778899AABBCCDDEEFF000102030405060708090A0B0C0D0E0F")
	if w := strings.ToUpper(hex.EncodeToString(aesKeyWrap(kek, key))); w != "28C9F404C4B810F4CBCCB35CFB87F8263F5786E2D80ED326CBC7F0E71A99F43BFB988B9B7A02DD21" {
		t.Fatalf("AES-KW = %s", w)
	}
	// Every content vector is recognised as ciphertext; tampering fails to open.
	for _, c := range got.Content {
		if !IsCiphertext(c.Value) || !IsContentField(c.Entity, c.Field) {
			t.Fatalf("%s.%s: %q", c.Entity, c.Field, c.Value)
		}
		k, _ := hex.DecodeString(c.Key)
		blk, _ := aes.NewCipher(k)
		gcm, _ := cipher.NewGCM(blk)
		body, _ := base64.RawURLEncoding.DecodeString(strings.TrimPrefix(c.Value, PrefixV1))
		if _, err := gcm.Open(nil, body[:12], body[12:], []byte(c.Entity+"\x00"+c.EntityID+"\x00other")); err == nil {
			t.Fatal("a value opened under another field's binding")
		}
	}
	// Every v2 vector carries its stamp in the clear and is an envelope.
	for _, c := range got.ContentV2 {
		if st, ok := Stamp(c.Value); !ok || st != c.Stamp || !IsEnvelope(c.Value) {
			t.Fatalf("%s.%s: stamp %d %v", c.Entity, c.Field, st, ok)
		}
	}
	for _, c := range got.Refused {
		_, ok := Stamp(c.Value)
		if (c.Reason == "malformed" && ok) || (c.Reason != "malformed" && IsV2(c.Value) && !ok) {
			t.Fatalf("%s: Stamp ok = %v", c.Name, ok)
		}
	}
}

// TestRecordSealShape: every vector seal has the shape the server accepts.
func TestRecordSealShape(t *testing.T) {
	for _, c := range generate(t).RecordSeal {
		if err := c.Record.Validate(); err != nil {
			t.Fatalf("%s: %v", c.Name, err)
		}
	}
	bad := generate(t).RecordSeal[0].Record
	bad.Seal = bad.Seal[:20]
	if err := bad.Validate(); err == nil {
		t.Fatal("a short seal was accepted")
	}
}

func TestStamp(t *testing.T) {
	key := seq(0, 32)
	for _, c := range []struct {
		name  string
		value string
		want  int64
		ok    bool
	}{
		{"one", sealV2(key, seq(1, 12), 1, "task", "t", "title", "a"), 1, true},
		{"max", sealV2(key, seq(1, 12), MaxStamp, "task", "t", "title", "a"), MaxStamp, true},
		{"zero", sealV2(key, seq(1, 12), 0, "task", "t", "title", "a"), 0, false},
		{"above max", sealV2(key, seq(1, 12), MaxStamp+1, "task", "t", "title", "a"), 0, false},
		{"v1", sealValue(key, seq(1, 12), "task", "t", "title", "a"), 0, false},
		{"plaintext", "enc:v2: a title someone typed", 0, false},
		{"empty body", PrefixV2, 0, false},
		{"not base64url", PrefixV2 + strings.Repeat("+", 48), 0, false},
	} {
		got, ok := Stamp(c.value)
		if got != c.want || ok != c.ok {
			t.Errorf("%s: Stamp = %d, %v; want %d, %v", c.name, got, ok, c.want, c.ok)
		}
	}
}
