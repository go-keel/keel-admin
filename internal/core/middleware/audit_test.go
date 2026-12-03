package middleware

import (
	"strings"
	"testing"
	"unicode/utf8"
)

func TestTruncateRunes_MultibyteUTF8(t *testing.T) {
	// 100 3-byte UTF-8 runes (300 bytes) fit inside varchar(255) without truncation.
	fits := strings.Repeat("\u4e2d", 100)
	if got := truncateRunes(fits, auditReasonMaxLen); got != fits {
		t.Fatalf("100 runes should not be truncated; got %d runes", utf8.RuneCountInString(got))
	}

	// 300 3-byte UTF-8 runes must be truncated at 255 runes, staying valid UTF-8.
	long := strings.Repeat("\u4e2d", 300)
	got := truncateRunes(long, auditReasonMaxLen)
	if !utf8.ValidString(got) {
		t.Fatalf("truncated string is not valid UTF-8")
	}
	if n := utf8.RuneCountInString(got); n != auditReasonMaxLen {
		t.Fatalf("rune count = %d, want %d", n, auditReasonMaxLen)
	}

	// Mixed ASCII + multi-byte boundary where byte 64 would land mid-rune.
	mixed := strings.Repeat("a", 63) + "\u4e2d\u6587"
	gotID := truncateRunes(mixed, targetIDMaxLen)
	if !utf8.ValidString(gotID) {
		t.Fatalf("truncated target_id is not valid UTF-8")
	}
	if gotID != strings.Repeat("a", 63)+"\u4e2d" {
		t.Fatalf("got %q, want 63 'a' + one rune", gotID)
	}
}
