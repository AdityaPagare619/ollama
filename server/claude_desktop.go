package server

import (
	"bytes"
	"encoding/json"
	"io"

	"github.com/gin-gonic/gin"
)

// claudeDesktopMiddleware swaps a name of Claude's for the model it stands for. Claude
// Desktop takes no other names, so ollama launch claude-desktop has it send both.
func claudeDesktopMiddleware(c *gin.Context) {
	var models map[string]string
	if json.Unmarshal([]byte(c.GetHeader("X-Ollama-Models")), &models) != nil {
		return
	}
	c.Request.Header.Del("X-Ollama-Models") // not for ollama.com
	body, err := readRequestBody(c.Request)
	if err != nil {
		return
	}
	name, _ := extractModelField(body)
	if model := models[name]; model != "" {
		body, _ = replaceJSONModelField(body, model)
		c.Request.Body = io.NopCloser(bytes.NewReader(body))
	}
}
