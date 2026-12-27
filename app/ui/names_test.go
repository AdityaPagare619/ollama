//go:build windows || darwin

package ui

import (
	"testing"
)

func TestModelName(t *testing.T) {
	for raw, want := range map[string]string{
		"gemma4:12b":           "Gemma 4 (12B)",
		"glm-5.4:cloud":        "GLM 5.4",
		"gemma4:31b-cloud":     "Gemma 4 (31B)",
		"someone/tuned:latest": "Tuned",
		"hf.co/someone/Meta-Llama-3.1-8B-Instruct-GGUF:Q4_K_M": "Meta Llama 3.1 8B Instruct",
	} {
		if got := modelName(raw); got != want {
			t.Errorf("modelName(%q) = %q, want %q", raw, got, want)
		}
	}
}

// TestSentenceCase checks a model's Title Case title is written as the
// app's titles are, keeping names.
func TestSentenceCase(t *testing.T) {
	for _, c := range []struct{ title, said, want string }{
		{"Eggs Added To List Md", "User: echo eggs >> list.md\nAssistant: Done.", "Eggs added to list md"},
		{"Plan A Trip To Lisbon", "User: plan a trip to Lisbon for me", "Plan a trip to Lisbon"},
		{"Llamas HTML Page Created", "User: make an html page about llamas", "Llamas HTML page created"},
		{"Hello Sam", "User: hi", "Hello Sam"},
		{"What I Do When I'm Bored", "User: what do i do when i'm bored", "What I do when I'm bored"},
		{"Fix the cart total", "User: Fix The Cart", "Fix the cart total"},
		{"Set Up iPhone Backup", "User: set up my iPhone backup", "Set up iPhone backup"},
		{"Plan a Trip to Lisbon", "User: plan a trip to Lisbon", "Plan a trip to Lisbon"},
	} {
		if got := sentenceCase(c.title, c.said); got != c.want {
			t.Errorf("sentenceCase(%q) = %q, want %q", c.title, got, c.want)
		}
	}
}
