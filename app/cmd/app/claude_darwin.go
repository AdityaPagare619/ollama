package main

import (
	"log/slog"
	"net/http"
	"net/http/httputil"
	"time"

	"github.com/ollama/ollama/cmd/launch"
	"github.com/ollama/ollama/envconfig"
)

// serveClaude moves Claude Desktop to Ollama's server from the gateway that earlier
// versions of the app ran. A Claude that's open asks the gateway until it's reopened, so
// that's passed on.
func serveClaude() {
	claude := &launch.ClaudeDesktop{}
	if !claude.UsesOllamaGateway() {
		return
	}
	go func() {
		for err := claude.MoveToServer(); err != nil; err = claude.MoveToServer() {
			slog.Warn("failed to move Claude Desktop to the server", "error", err)
			time.Sleep(time.Minute)
		}
	}()
	err := http.ListenAndServe(launch.ClaudeDesktopAppAddr, httputil.NewSingleHostReverseProxy(envconfig.ConnectableHost()))
	slog.Warn("failed to pass Claude Desktop on to the server", "error", err)
}
