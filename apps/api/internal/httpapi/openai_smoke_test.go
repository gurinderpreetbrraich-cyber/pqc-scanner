//go:build providercheck

package httpapi

import (
	"net/http"
	"os"
	"testing"
)

func TestOpenAIPreflight(t *testing.T) {
	if os.Getenv("PQC_PREFLIGHT_ONCE") != "yes" || os.Getenv("CI") != "" {
		t.Fatal("use the local preflight script with --paid-once outside CI")
	}
	key := os.Getenv("PQC_PREFLIGHT_KEY")
	if key == "" {
		t.Fatal("missing dedicated preflight key")
	}
	checkSyntheticSchedule(t, &http.Transport{}, key)
}
