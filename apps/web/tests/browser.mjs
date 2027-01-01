// Run with npm run test:browser against a local, unconfigured production build.
// Set CHROMIUM_PATH for a system browser or install Chromium with playwright-core.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";

const origin = "http://127.0.0.1:3511";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
try {
  const page = await browser.newPage({ reducedMotion: "reduce" });
  const report = {
    status: "complete",
    host: "example.test",
    score: 81,
    verdict: "Test result",
    quantum_safe_key_exchange: true,
    probes: [
      {
        name: "Browser",
        success: true,
        version: "TLS 1.3",
        group: "X25519MLKEM768",
        cipher: "TLS_AES_128_GCM_SHA256",
      },
    ],
    findings: [
      {
        severity: "good",
        title: "Hybrid key exchange observed",
        evidence: "The hybrid-only handshake succeeded.",
      },
    ],
    unknowns: ["Internal services"],
    certificate: { issuer: "Test authority" },
  };
  const submissions = [];
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin === origin && route.request().method() === "GET")
      return route.continue();
    if (url.origin !== "http://localhost:8080") return route.abort();
    if (url.pathname === "/v1/scans") {
      submissions.push(route.request().postDataJSON());
      return route.fulfill({ json: { scan_id: "test" } });
    }
    if (url.pathname === "/v1/scans/test")
      return route.fulfill({ json: report });
    return route.fulfill({ json: { scans: [] } });
  });
  async function checkLayout() {
    for (const width of [1440, 1024, 920, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(() => document.fonts.ready);
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth),
        width,
        page.url(),
      );
    }
  }
  await page.goto(origin, { waitUntil: "networkidle" });
  await checkLayout();
  await page.getByText("Replay probes").click();
  await page.getByText("Probing…").waitFor();
  await page.getByText("Replay probes").waitFor();
  assert.deepEqual(submissions, []);
  await page.locator("summary").first().click();
  await page.getByLabel("Domain to scan").fill("example.test");
  await page.getByRole("button", { name: "Run free scan" }).click();
  await page.getByRole("heading", { name: report.host }).waitFor();
  assert.deepEqual(submissions, [{ host: report.host }]);
  await checkLayout();
  await page.getByRole("link", { name: "Dashboard" }).click();
  await page.getByText("are unavailable", { exact: false }).waitFor();
  await checkLayout();
  await page.getByRole("link", { name: /Return to public scanner/ }).click();
  await page.getByLabel("Domain to scan").waitFor();
  assert.equal(submissions.length, 1);
} finally {
  await browser.close();
}
