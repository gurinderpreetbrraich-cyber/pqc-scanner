package httpapi

import (
	"context"
	"errors"
	"net/http"
	"net/url"
	"slices"
	"strings"

	"github.com/golang-jwt/jwt/v5"
)

type workspaceKey struct{}

// Workspace returns the verified personal scope. The empty scope is public.
func Workspace(ctx context.Context) string {
	v, _ := ctx.Value(workspaceKey{}).(string)
	return v
}

type Identity struct {
	Scope string
	Org   string
	Role  string
}

type VerifySession func(string) (Identity, error)

type sessionClaims struct {
	jwt.RegisteredClaims
	Organization *struct {
		ID   string `json:"id"`
		Role string `json:"rol"`
	} `json:"o"`
	LegacyID   string `json:"org_id"`
	LegacyRole string `json:"org_role"`
	Party      string `json:"azp"`
	Session    string `json:"sid"`
	Status     string `json:"sts"`
}

// ClerkVerifier uses a pinned instance key. No network or token-selected keys.
func ClerkVerifier(issuer, key string, origins []string) (VerifySession, error) {
	u, err := url.Parse(issuer)
	if err != nil || u.Scheme != "https" || u.Host == "" || u.Path != "" || u.RawQuery != "" || u.Fragment != "" || u.User != nil {
		return nil, errors.New("expected Clerk HTTPS issuer origin")
	}
	public, err := jwt.ParseRSAPublicKeyFromPEM([]byte(strings.ReplaceAll(key, `\n`, "\n")))
	if err != nil {
		return nil, err
	}
	parser := jwt.NewParser(jwt.WithValidMethods([]string{"RS256"}), jwt.WithIssuer(issuer), jwt.WithExpirationRequired(), jwt.WithIssuedAt())
	return func(raw string) (Identity, error) {
		var c sessionClaims
		token, err := parser.ParseWithClaims(raw, &c, func(*jwt.Token) (any, error) { return public, nil })
		if err != nil || !token.Valid || c.NotBefore == nil || c.IssuedAt == nil || c.Session == "" || c.Subject == "" || c.Party == "" || !slices.Contains(origins, c.Party) || (c.Status != "" && c.Status != "active") {
			return Identity{}, errors.New("invalid session")
		}
		org, role := c.LegacyID, c.LegacyRole
		if c.Organization != nil {
			if org != "" || role != "" || c.Organization.ID == "" {
				return Identity{}, errors.New("invalid organization")
			}
			org, role = c.Organization.ID, c.Organization.Role
		}
		if org == "" && role == "" {
			return Identity{Scope: issuer + "|" + c.Subject, Role: "owner"}, nil
		}
		role = strings.TrimPrefix(role, "org:")
		if !strings.HasPrefix(org, "org_") || !slices.Contains([]string{"admin", "analyst", "member", "viewer"}, role) {
			return Identity{}, errors.New("unsupported organization or role")
		}
		return Identity{Scope: "team:" + issuer + "|" + org, Org: org, Role: role}, nil
	}, nil
}

func (s *Server) private(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "private, no-store")
		if s.Verify == nil {
			writeError(w, 503, "Private workspaces are unavailable.")
			return
		}
		scheme, raw, _ := strings.Cut(r.Header.Get("Authorization"), " ")
		if strings.EqualFold(scheme, "Bearer") && raw != "" {
			if id, err := s.Verify(raw); err == nil && id.Scope != "" {
				if id.Org != r.Header.Get("X-Workspace") {
					writeError(w, 403, "Workspace changed. Reload the dashboard.")
					return
				}
				if r.Method != "GET" && r.Method != "HEAD" && id.Role != "admin" && id.Role != "owner" &&
					!(r.Method == "POST" && r.URL.Path == "/v1/workspace/scans" && id.Role == "analyst") {
					writeError(w, 403, "Your role does not allow this action.")
					return
				}
				ctx := context.WithValue(r.Context(), workspaceKey{}, id.Scope)
				next.ServeHTTP(w, r.WithContext(ctx))
				return
			}
		}
		w.Header().Set("WWW-Authenticate", "Bearer")
		writeError(w, 401, "Sign in to open your workspace.")
	})
}
