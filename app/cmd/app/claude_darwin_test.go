package main

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/ollama/ollama/app/ui"
	"github.com/ollama/ollama/cmd/launch"
	"github.com/ollama/ollama/internal/proxy"
)

func TestClaudeModels(t *testing.T) {
	t.Setenv("HOME", t.TempDir())
	was := ui.OllamaDotCom
	defer func() { ui.OllamaDotCom = was }()
	offline := httptest.NewServer(http.NotFoundHandler())
	defer offline.Close()
	ui.OllamaDotCom = offline.URL

	check := func(when string, want map[string]string) {
		t.Helper()
		got := proxy.ClaudeDesktopMappings(claudeModels())
		if len(got) != len(want) {
			t.Fatalf("%s, models = %v, want %v", when, got, want)
		}
		for route, model := range want {
			if got[route] != model {
				t.Errorf("%s, models = %v, want %v", when, got, want)
			}
		}
	}
	check("offline with none chosen", map[string]string{"claude-sonnet-5": "gemma4:31b-cloud"})

	chosen := map[string]string{"claude-sonnet-5": "qwen4", "claude-opus-5": "glm-5.4:cloud"}
	if err := launch.SaveClaudeDesktopModelMappings(chosen); err != nil {
		t.Fatal(err)
	}
	check("once chosen", chosen)
}
