package httpapi

import (
	"context"
	"reflect"
	"testing"

	"github.com/gurinderpreet/pqc-scanner/internal/scan"
)

func TestStandardPlanKeepsEvidenceAndOrdersPrerequisites(t *testing.T) {
	rep := &scan.Report{AssessmentVersion: 1, Findings: []scan.Finding{
		{Title: "X25519MLKEM768 not observed", Severity: "warning", Action: "Review provider settings"},
		{Title: "Observation only", Severity: "good"},
		{Title: "TLS 1.3 not negotiated", Severity: "hygiene", Action: "Enable TLS 1.3"},
		{Title: "Certificate expired", Severity: "critical", Action: "Renew"},
		{Title: "AES-128 bulk cipher", Severity: "info", Action: "Review policy"},
		{Title: "No OCSP stapling observed", Severity: "hygiene", Action: "Review stapling"},
		{Title: "Legacy TLS still accepted: TLS 1.0", Severity: "hygiene", Action: "Update minimum"},
		{Title: "Empty", Severity: "warning", Action: "  "},
	}}
	srv := New(NewMemoryStore(), nil)
	srv.Planner = func(context.Context, []task) ([]assignment, error) {
		t.Fatal("standard plan contacted a provider")
		return nil, nil
	}
	got := srv.buildPlan(t.Context(), rep, false)
	want := []assignment{{4, "Now", "PKI"}, {3, "Now", "Platform"}, {1, "Now", "Platform"}, {6, "Next", "PKI"}, {7, "Next", "Platform"}, {5, "Later", "Security"}, {0, "Verify", "Security"}}
	if got.Source != "template" || len(got.Steps) != len(want) {
		t.Fatalf("%+v", got)
	}
	for i, a := range want {
		step := got.Steps[i]
		if step.assignment != a || step.Action == "" || (a.Finding != 0 && step.Action != rep.Findings[a.Finding-1].Action) {
			t.Fatalf("step %d: %+v", i, step)
		}
	}
	srv.Planner = nil
	fallback := srv.buildPlan(t.Context(), rep, true)
	if fallback.Source != "fallback" || !reflect.DeepEqual(got.Steps, fallback.Steps) {
		t.Fatal("fallback differs")
	}
}

func TestTemplateBoundaries(t *testing.T) {
	srv := New(NewMemoryStore(), nil)
	for _, tc := range []struct {
		name          string
		report        scan.Report
		source, phase string
		count         int
	}{
		{"no actions", scan.Report{AssessmentVersion: 1}, "template", "Verify", 1},
		{"incomplete", scan.Report{AssessmentVersion: 1, Inconclusive: true, Findings: []scan.Finding{{Action: "Skip"}}}, "inconclusive", "Now", 1},
		{"legacy report", scan.Report{}, "inconclusive", "Now", 1},
		{"standalone upgrade", scan.Report{AssessmentVersion: 1, Findings: []scan.Finding{{Title: "TLS 1.3 not negotiated", Severity: "hygiene", Action: "Upgrade"}}}, "template", "Next", 2},
	} {
		t.Run(tc.name, func(t *testing.T) {
			got := srv.buildPlan(t.Context(), &tc.report, false)
			if got.Source != tc.source || len(got.Steps) != tc.count || got.Steps[0].Phase != tc.phase || got.Steps[tc.count-1].Finding != 0 {
				t.Fatalf("%+v", got)
			}
		})
	}
}
