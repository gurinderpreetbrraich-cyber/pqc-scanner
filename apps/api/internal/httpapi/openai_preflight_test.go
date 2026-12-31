package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"reflect"
	"strings"
	"testing"
	"time"
)

// No report, workspace, database or customer inputs.
func checkSyntheticSchedule(t *testing.T, transport http.RoundTripper, key string) {
	t.Helper()
	calls := 0
	client := &http.Client{
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
		Transport: testTransport(func(r *http.Request) (*http.Response, error) {
			calls++
			if calls != 1 || r.Method != http.MethodPost || r.URL.String() != "https://api.openai.com/v1/chat/completions" {
				return nil, errors.New("unexpected preflight request")
			}
			return transport.RoundTrip(r)
		}),
	}
	ctx, cancel := context.WithTimeout(t.Context(), 12*time.Second)
	defer cancel()
	tasks := []task{{1, "certificate lifecycle", "critical"}, {2, "protocol upgrade", "info"}}
	result, err := plannerClient(client, key, "gpt-5.4-mini")(ctx, tasks)
	if calls != 1 || err != nil || !validSchedule(tasks, result) {
		t.Fatal("expected one valid schedule for two synthetic findings")
	}
}

func TestSyntheticSchedule(t *testing.T) {
	checkSyntheticSchedule(t, testTransport(func(r *http.Request) (*http.Response, error) {
		defer r.Body.Close()
		var req struct {
			Model    string
			Store    *bool
			Max      int `json:"max_completion_tokens"`
			Messages []struct{ Role, Content string }
			Format   struct {
				Type   string
				Schema struct{ Strict bool } `json:"json_schema"`
			} `json:"response_format"`
		}
		if json.NewDecoder(r.Body).Decode(&req) != nil || req.Model != "gpt-5.4-mini" || req.Store == nil || *req.Store || req.Max != 2048 ||
			req.Format.Type != "json_schema" || !req.Format.Schema.Strict || len(req.Messages) != 2 || req.Messages[0].Role != "system" || req.Messages[1].Role != "user" ||
			r.Header.Get("Authorization") != "Bearer fixture" {
			t.Fatal("unexpected provider request settings")
		}
		var input []map[string]any
		want := []map[string]any{
			{"finding": float64(1), "category": "certificate lifecycle", "severity": "critical"},
			{"finding": float64(2), "category": "protocol upgrade", "severity": "info"},
		}
		if json.Unmarshal([]byte(req.Messages[1].Content), &input) != nil || !reflect.DeepEqual(input, want) {
			t.Fatal("unexpected synthetic input")
		}
		const schedule = `{"steps":[{"finding":1,"phase":"Now","owner":"PKI"},{"finding":2,"phase":"Next","owner":"Platform"}]}`
		content, err := json.Marshal(schedule)
		if err != nil {
			t.Fatal(err)
		}
		reply := `{"choices":[{"finish_reason":"stop","message":{"content":` + string(content) + `}}]}`
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(reply))}, nil
	}), "fixture")
}
