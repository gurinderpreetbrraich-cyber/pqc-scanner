package main

import "testing"

func TestProductionConfig(t *testing.T) {
	cfg := map[string]string{"APP_ENV": "production", "CLERK_BILLING_ENABLED": "true", "DATABASE_URL": "postgres://db", "CLERK_ISSUER": "https://issuer.example", "CLERK_JWT_KEY": "fixture", "PUBLIC_BASE_URL": "https://api.example", "ALLOWED_ORIGINS": "https://app.example,https://other.example", "LLM_API_KEY": "fixture", "LLM_MODEL": "fixture"}
	get := func(k string) string { return cfg[k] }
	if err := validateConfig(get); err != nil {
		t.Fatal(err)
	}
	for k, values := range map[string][]string{"APP_ENV": {"prod"}, "CLERK_BILLING_ENABLED": {"", "false", "TRUE"}, "DATABASE_URL": {""}, "CLERK_ISSUER": {""}, "CLERK_JWT_KEY": {""}, "PUBLIC_BASE_URL": {"https://app.example/path"}, "ALLOWED_ORIGINS": {"http://example.com", "https://*.example.com", "https://app.example,"}, "LLM_API_KEY": {""}, "LLM_MODEL": {""}} {
		old := cfg[k]
		for _, v := range values {
			cfg[k] = v
			if validateConfig(get) == nil {
				t.Errorf("accepted invalid %s", k)
			}
		}
		cfg[k] = old
	}
	delete(cfg, "LLM_API_KEY")
	delete(cfg, "LLM_MODEL")
	if err := validateConfig(get); err != nil {
		t.Fatal("cannot pause provider", err)
	}
	if err := validateConfig(func(string) string { return "" }); err != nil {
		t.Fatal(err)
	}
}
