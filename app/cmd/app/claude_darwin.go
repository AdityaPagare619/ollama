package main

import (
	"log/slog"
	"net/http"
	"time"

	"github.com/ollama/ollama/app/ui"
	"github.com/ollama/ollama/cmd/launch"
	"github.com/ollama/ollama/envconfig"
	"github.com/ollama/ollama/internal/proxy"
)

// serveClaude runs the gateway Claude Desktop reaches Ollama through, for people
// who connected it with an earlier version of the app. They disconnect it with
// ollama launch claude-desktop --restore.
func serveClaude() {
	if !(&launch.ClaudeDesktop{}).UsesOllamaGateway() {
		return
	}
	models := claudeModels()
	if len(models) == 0 {
		slog.Warn("no models for Claude Desktop")
		return
	}
	gateway, err := proxy.NewClaudeDesktop(proxy.ClaudeDesktopConfig{
		ListenAddr: proxy.DefaultClaudeDesktopListenAddr,
		OllamaURL:  envconfig.ConnectableHost().String(),
		Model:      models[0].OllamaModel,
		Models:     models,
	})
	if err == nil {
		err = gateway.Start()
	}
	if err != nil {
		slog.Warn("failed to start Claude Desktop's gateway", "error", err)
	}
}

// claudeModels are the models the person chose for Claude Desktop, or else those
// ollama.com recommends.
func claudeModels() []proxy.ClaudeDesktopModel {
	chosen := launch.ClaudeDesktopModels()
	models := proxy.ClaudeDesktopModelsFromCloudInventory(chosen)
	if mappings := launch.ClaudeDesktopModelMappings(); len(mappings) > 0 {
		return proxy.MapClaudeDesktopModels(models, mappings)
	}
	if len(chosen) > 0 {
		return proxy.SelectClaudeDesktopModels(models, chosen)
	}
	req, err := http.NewRequest(http.MethodGet, ui.OllamaDotCom+"/api/experimental/model-recommendations?app=claude-desktop", nil)
	if err == nil {
		models, err = proxy.FetchClaudeDesktopModels(&http.Client{Timeout: 3 * time.Second}, req)
	}
	if err != nil {
		models = proxy.DefaultClaudeDesktopModels()
	}
	return proxy.MapClaudeDesktopModels(models, proxy.DefaultClaudeDesktopMappingsForModels(models))
}
