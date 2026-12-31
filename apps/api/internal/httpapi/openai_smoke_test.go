//go:build providercheck

package httpapi

import (
	"context"
	"os"
	"testing"
	"time"
)

// Explicit paid preflight only. Never accept report data as input.
func TestOpenAIPreflight(t *testing.T) {
	key, model := os.Getenv("LLM_API_KEY"), os.Getenv("LLM_MODEL")
	if key == "" || model == "" {
		t.Fatal("missing provider configuration")
	}
	ctx, cancel := context.WithTimeout(t.Context(), 12*time.Second)
	defer cancel()
	tasks := []task{{1, "certificate lifecycle", "critical"}, {2, "protocol upgrade", "info"}}
	result, err := OpenAIPlanner(key, model)(ctx, tasks)
	if err != nil || !validSchedule(tasks, result) {
		t.Fatal("provider did not return a valid schedule")
	}
}
