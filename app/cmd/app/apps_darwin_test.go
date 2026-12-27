//go:build darwin

package main

import (
	"path/filepath"
	"testing"

	"github.com/ollama/ollama/app/store"
	"github.com/ollama/ollama/cmd/launch"
)

func TestDesktopModelsClaudeSummaryPreservesMappingsWithoutCatalog(t *testing.T) {
	t.Setenv("HOME", t.TempDir())
	previousStore, previousInstalled := appStore, claudeDesktopInstalled
	appStore = &store.Store{DBPath: filepath.Join(t.TempDir(), "db.sqlite")}
	claudeDesktopInstalled = func() bool { return false }
	claudeProxyMu.Lock()
	previousGateway, previousAvailable := claudeAppProxy, claudeAvailableModels
	claudeAppProxy, claudeAvailableModels = nil, nil
	claudeProxyMu.Unlock()
	t.Cleanup(func() {
		appStore.Close()
		appStore, claudeDesktopInstalled = previousStore, previousInstalled
		claudeProxyMu.Lock()
		claudeAppProxy, claudeAvailableModels = previousGateway, previousAvailable
		claudeProxyMu.Unlock()
	})
	if err := launch.SaveClaudeDesktopModelMappings(map[string]string{"claude-sonnet-5": "saved-model"}); err != nil {
		t.Fatal(err)
	}
	status := claudeDesktopSettingsSummary()
	for _, mapping := range status.Mappings {
		if mapping.RouteID == "claude-sonnet-5" && mapping.Model == "saved-model" {
			for _, model := range status.Models {
				if model.Name == mapping.Model && model.Availability == "unknown" {
					return
				}
			}
		}
	}
	t.Fatalf("saved mapping missing from summary: %#v", status)
}
