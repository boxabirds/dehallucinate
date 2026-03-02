package core_test

import (
	"testing"

	"github.com/dehallucinate/dehallucinate-go/core"
	"github.com/dehallucinate/dehallucinate-go/testutil"
)

// --- Normalise tests ---

func TestNormalise_FixtureDriven(t *testing.T) {
	allCases := testutil.MustLoadTestCases()

	transforms := []string{
		"case_variant",
		"extension_variant",
		"separator_variant",
		"url_encoded",
		"date_prefix",
		"trailing_slash",
	}

	for _, transform := range transforms {
		filtered := testutil.FilterByTransform(allCases, transform)
		if len(filtered) == 0 {
			t.Errorf("no fixture cases for transform %q", transform)
			continue
		}

		t.Run(transform, func(t *testing.T) {
			for _, tc := range filtered {
				tc := tc
				t.Run(tc.ID, func(t *testing.T) {
					if tc.ExpectedMatch == nil {
						t.Skipf("no expected match for %s", tc.ID)
						return
					}

					got := core.Normalise(tc.InputSlug)
					want := core.Normalise(tc.ExpectedMatch.Slug)
					if got != want {
						t.Errorf("Normalise(%q) = %q, want %q (to match slug %q)",
							tc.InputSlug, got, want, tc.ExpectedMatch.Slug)
					}
				})
			}
		})
	}
}

func TestNormalise_EmptySlug(t *testing.T) {
	allCases := testutil.MustLoadTestCases()
	emptyCases := testutil.FilterByTransform(allCases, "empty_slug")

	if len(emptyCases) == 0 {
		t.Fatal("no empty_slug fixture cases found")
	}

	for _, tc := range emptyCases {
		tc := tc
		t.Run(tc.ID, func(t *testing.T) {
			got := core.Normalise(tc.InputSlug)
			if got != "" {
				t.Errorf("Normalise(%q) = %q, want empty string", tc.InputSlug, got)
			}
		})
	}
}

func TestNormalise_TableDriven(t *testing.T) {
	tests := []struct {
		name  string
		input string
		want  string
	}{
		{name: "empty_string", input: "", want: ""},
		{name: "lowercase_passthrough", input: "hello-world", want: "hello-world"},
		{name: "uppercase", input: "HELLO-WORLD", want: "hello-world"},
		{name: "mixed_case", input: "Hello-World", want: "hello-world"},
		{name: "trailing_slash", input: "hello-world/", want: "hello-world"},
		{name: "leading_slash", input: "/hello-world", want: "hello-world"},
		{name: "both_slashes", input: "/hello-world/", want: "hello-world"},
		{name: "multiple_trailing_slashes", input: "hello-world///", want: "hello-world"},
		{name: "html_extension", input: "hello-world.html", want: "hello-world"},
		{name: "htm_extension", input: "hello-world.htm", want: "hello-world"},
		{name: "php_extension", input: "hello-world.php", want: "hello-world"},
		{name: "asp_extension", input: "hello-world.asp", want: "hello-world"},
		{name: "aspx_extension", input: "hello-world.aspx", want: "hello-world"},
		{name: "json_extension", input: "hello-world.json", want: "hello-world"},
		{name: "xml_extension", input: "hello-world.xml", want: "hello-world"},
		{name: "jsp_extension", input: "hello-world.jsp", want: "hello-world"},
		{name: "cfm_extension", input: "hello-world.cfm", want: "hello-world"},
		{name: "non_strippable_extension", input: "hello-world.png", want: "hello-world-png"},
		{name: "underscores_to_hyphens", input: "hello_world_test", want: "hello-world-test"},
		{name: "dots_to_hyphens", input: "hello.world.test", want: "hello-world-test"},
		{name: "spaces_to_hyphens", input: "hello world test", want: "hello-world-test"},
		{name: "multiple_hyphens", input: "hello---world", want: "hello-world"},
		{name: "date_prefix_ymd", input: "2024/05/15/my-article", want: "my-article"},
		{name: "date_prefix_ym", input: "2024/05/my-article", want: "my-article"},
		{name: "url_encoded_hyphens", input: "hello%2Dworld", want: "hello-world"},
		{name: "url_encoded_spaces", input: "hello%20world", want: "hello-world"},
		{name: "whitespace_only", input: "   ", want: ""},
		{name: "slashes_only", input: "///", want: ""},
		{name: "single_slash", input: "/", want: ""},
		{name: "mixed_separators", input: "hello_world.test/page", want: "hello-world-test-page"},
		{name: "extension_case_insensitive", input: "page.HTML", want: "page"},
		{name: "leading_trailing_hyphens_after_normalise", input: "---hello---", want: "hello"},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got := core.Normalise(tt.input)
			if got != tt.want {
				t.Errorf("Normalise(%q) = %q, want %q", tt.input, got, tt.want)
			}
		})
	}
}

// --- Tokenise tests ---

func TestTokenise_TableDriven(t *testing.T) {
	tests := []struct {
		name  string
		input string
		want  []string
	}{
		{
			name:  "empty_string",
			input: "",
			want:  nil,
		},
		{
			name:  "single_word",
			input: "hello",
			want:  []string{"hello"},
		},
		{
			name:  "multiple_words_sorted",
			input: "zulu-alpha-bravo",
			want:  []string{"alpha", "bravo", "zulu"},
		},
		{
			name:  "removes_stop_words",
			input: "the-quick-and-easy-guide-to-css",
			want:  []string{"css", "easy", "guide", "quick"},
		},
		{
			name:  "deduplicates",
			input: "css-css-tricks",
			want:  []string{"css", "tricks"},
		},
		{
			name:  "normalises_before_tokenising",
			input: "Hello_World.HTML",
			want:  []string{"hello", "world"},
		},
		{
			name:  "whitespace_only",
			input: "   ",
			want:  nil,
		},
		{
			name:  "all_stop_words",
			input: "the-and-of-in-on",
			want:  nil,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got := core.Tokenise(tt.input)
			if !strSlicesEqual(got, tt.want) {
				t.Errorf("Tokenise(%q) = %v, want %v", tt.input, got, tt.want)
			}
		})
	}
}

func TestTokenise_AllStopWordsFilteredIndividually(t *testing.T) {
	for word := range core.StopWords {
		t.Run(word, func(t *testing.T) {
			got := core.Tokenise(word)
			if got != nil {
				t.Errorf("Tokenise(%q) = %v, want nil (stop word should be filtered)", word, got)
			}
		})
	}
}

// strSlicesEqual compares two string slices (nil-safe).
func strSlicesEqual(a, b []string) bool {
	if len(a) == 0 && len(b) == 0 {
		return true
	}
	if len(a) != len(b) {
		return false
	}
	for i := range a {
		if a[i] != b[i] {
			return false
		}
	}
	return true
}
