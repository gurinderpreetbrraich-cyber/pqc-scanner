package main

import (
	"fmt"
	"net/url"
	"strings"
)

func validateConfig(get func(string) string) error {
	env, billing := get("APP_ENV"), get("CLERK_BILLING_ENABLED")
	switch env {
	case "", "development", "test", "staging", "production":
	default:
		return fmt.Errorf("unknown APP_ENV")
	}
	switch billing {
	case "", "true", "false":
	default:
		return fmt.Errorf("CLERK_BILLING_ENABLED must be true or false")
	}
	key, model := get("LLM_API_KEY"), get("LLM_MODEL")
	if (key == "") != (model == "") || strings.ContainsAny(key+model, " \n\t\r") {
		return fmt.Errorf("set both LLM_API_KEY and LLM_MODEL or neither")
	}
	if key != "" && billing != "true" && !(env == "development" && billing == "false") {
		return fmt.Errorf("OpenAI requires Clerk Billing except in explicit development mode")
	}
	if env != "production" && env != "staging" && billing != "true" {
		return nil
	}
	for _, name := range []string{"DATABASE_URL", "CLERK_ISSUER", "CLERK_JWT_KEY", "CLERK_BILLING_ENABLED", "ALLOWED_ORIGINS", "PUBLIC_BASE_URL"} {
		if strings.TrimSpace(get(name)) == "" {
			return fmt.Errorf("%s is required", name)
		}
	}
	if env == "production" || env == "staging" {
		for _, raw := range append(strings.Split(get("ALLOWED_ORIGINS"), ","), get("PUBLIC_BASE_URL")) {
			u, err := url.Parse(raw)
			if err != nil || u.Scheme != "https" || u.Hostname() == "" || strings.ContainsAny(raw, "*?#") || u.User != nil || u.Path != "" {
				return fmt.Errorf("ALLOWED_ORIGINS and PUBLIC_BASE_URL require exact HTTPS origins")
			}
		}
	}
	return nil
}
