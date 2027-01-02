package httpapi_test

import (
	"context"
	"crypto/rand"
	"crypto/rsa"
	"crypto/x509"
	"encoding/json"
	"encoding/pem"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/gurinderpreet/pqc-scanner/internal/httpapi"
	"github.com/gurinderpreet/pqc-scanner/internal/scan"
	"github.com/gurinderpreet/pqc-scanner/internal/store"
)

func TestSession(t *testing.T) {
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatal(err)
	}
	der, err := x509.MarshalPKIXPublicKey(&key.PublicKey)
	if err != nil {
		t.Fatal(err)
	}
	public := string(pem.EncodeToMemory(&pem.Block{Type: "PUBLIC KEY", Bytes: der}))
	const issuer = "https://issuer.example"
	const app = "https://app.example"
	verify, err := httpapi.ClerkVerifier(issuer, public, []string{app})
	if err != nil {
		t.Fatal(err)
	}
	now := time.Now().Unix()
	t.Run("same-origin proxy", func(t *testing.T) {
		const proxy = app + "/__clerk"
		for _, invalid := range []string{issuer + "/__clerk", app + "/other", proxy + "/", proxy + "?x", proxy + "#fragment", app + "/%5f_clerk"} {
			if _, err := httpapi.ClerkVerifier(invalid, public, []string{app}); err == nil {
				t.Fatalf("accepted invalid issuer %s", invalid)
			}
		}
		check, err := httpapi.ClerkVerifier(proxy, public, []string{app})
		if err != nil {
			t.Fatal(err)
		}
		for _, iss := range []string{proxy, app, issuer} {
			c := jwt.MapClaims{"iss": iss, "sub": "user_1", "sid": "session", "azp": app, "iat": now, "nbf": now - 1, "exp": now + 60}
			raw, err := jwt.NewWithClaims(jwt.SigningMethodRS256, c).SignedString(key)
			if err != nil {
				t.Fatal(err)
			}
			id, err := check(raw)
			if (err == nil) != (iss == proxy) || (err == nil && id.Scope != proxy+"|user_1") {
				t.Fatalf("unexpected verification result for %s", iss)
			}
		}
	})
	for name, override := range map[string]jwt.MapClaims{
		"valid": {}, "team": {"o": map[string]string{"id": "org_a", "rol": "admin"}}, "unsupported": {"o": map[string]string{"id": "org_a", "rol": "owner"}}, "missing role": {"o": map[string]string{"id": "org_a"}}, "issuer": {"iss": app}, "party": {"azp": issuer}, "expired": {"exp": now - 1}, "pending": {"sts": "pending"}, "no user": {"sub": ""}, "no session": {"sid": ""}, "future": {"nbf": now + 60}, "missing expiration": {"exp": nil},
	} {
		t.Run(name, func(t *testing.T) {
			c := jwt.MapClaims{"iss": issuer, "sub": "user_1", "sid": "session", "azp": app, "iat": now, "nbf": now - 1, "exp": now + 60}
			for k, v := range override {
				c[k] = v
			}
			raw, err := jwt.NewWithClaims(jwt.SigningMethodRS256, c).SignedString(key)
			if err != nil {
				t.Fatal(err)
			}
			id, err := verify(raw)
			if name == "team" {
				if err != nil || id.Org != "org_a" || id.Role != "admin" || id.Scope != "team:"+issuer+"|org_a" {
					t.Fatal("incorrect team claims")
				}
			} else if name == "valid" {
				if err != nil || id.Scope != issuer+"|user_1" {
					t.Fatal("valid identity rejected")
				}
			} else if err == nil || id.Scope != "" {
				t.Fatal("invalid session accepted")
			}
		})
	}
}

func TestWorkspaceIsolation(t *testing.T) {
	t.Run("memory", func(t *testing.T) { exercise(t, httpapi.NewMemoryStore()) })
	t.Run("postgres", func(t *testing.T) {
		url := os.Getenv("TEST_DATABASE_URL")
		if url == "" {
			t.Skip("set TEST_DATABASE_URL for integration tests")
		}
		pg, err := store.New(t.Context(), url)
		if err != nil {
			t.Fatal(err)
		}
		defer pg.Close()
		exercise(t, pg)
	})
}

func exercise(t *testing.T, st httpapi.Store) {
	t.Helper()
	srv := httpapi.New(st, func(ctx context.Context, host, port string) (*scan.Report, error) {
		return &scan.Report{Host: host, Score: 93, QuantumSafeKE: true}, nil
	})
	h := srv.Handler()
	const path = "/v1/workspace/scans"
	request := func(user, method, url string, want int) string {
		t.Helper()
		r := httptest.NewRequest(method, url, strings.NewReader(`{"host":"same.example.com"}`))
		if user != "" {
			r.Header.Set("Authorization", "Bearer "+user)
		}
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if w.Code != want {
			t.Fatalf("%s %s got %d want %d: %s", method, url, w.Code, want, w.Body.String())
		}
		if strings.HasPrefix(url, "/v1/workspace/") && w.Header().Get("Cache-Control") != "private, no-store" {
			t.Fatal("cacheable response")
		}
		return w.Body.String()
	}
	request("", "GET", path, 503)
	prefix := time.Now().UTC().Format(time.RFC3339Nano)
	srv.Verify = func(raw string) (httpapi.Identity, error) {
		if raw == "alice" || raw == "bob" {
			return httpapi.Identity{Scope: prefix + raw, Role: "owner"}, nil
		}
		return httpapi.Identity{}, nil
	}
	request("", "GET", path, 401)
	request("invalid", "POST", path, 401)
	request("alice", "POST", "/v1/scans", 400)
	for _, user := range []string{"alice", "bob"} {
		var accepted struct {
			ID string `json:"scan_id"`
		}
		if err := json.Unmarshal([]byte(request(user, "POST", path, 202)), &accepted); err != nil || accepted.ID == "" {
			t.Fatal("missing ID")
		}
		id := accepted.ID
		deadline := time.Now().Add(5 * time.Second)
		for {
			body := request(user, "GET", path+"/"+id, 200)
			if strings.Contains(body, `"status":"complete"`) {
				if strings.Contains(body, `"change":`) {
					t.Fatal("foreign comparison")
				}
				break
			}
			if time.Now().After(deadline) {
				t.Fatal("async result missing")
			}
			time.Sleep(time.Millisecond * 10)
		}
		other := "bob"
		if user == "bob" {
			other = "alice"
		}
		request(other, "GET", path+"/"+id, 404)
		request("", "GET", "/v1/scans/"+id, 404)
		for _, url := range []string{path, "/v1/workspace/domains/same.example.com/scans"} {
			if !strings.Contains(request(user, "GET", url, 200), id) || strings.Contains(request(other, "GET", url, 200), id) {
				t.Fatal("incorrect workspace list")
			}
		}
		if strings.Contains(request("", "GET", "/v1/domains/same.example.com/scans", 200), id) {
			t.Fatal("private scan in public history")
		}
	}
}
