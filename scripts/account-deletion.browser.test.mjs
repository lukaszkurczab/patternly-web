// Controlled browser tests of the real deletion panel. Firebase is aliased only here and the API is
// answered by the test; the real SDK, Auth emulator and backend are checked by the backend suite.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { test, before, after } from "node:test";
import { createServer } from "vite";
import { chromium, expect } from "playwright/test";
import viteConfig from "../vite.config.js";
import { resolveAccountDeletionConfig } from "../src/accountDeletionConfig.js";
import { createAppProducedPublicLegalTestArtifact } from "./publicLegalTestArtifact.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const port = Number(process.env.ACCOUNT_DELETION_TEST_PORT || 25189);
const origin = `http://127.0.0.1:${port}`;
const api = "http://127.0.0.1:28080";
const deletionUrl = `${api}/v1/web/account/deletion`;
const statusUrl = `${deletionUrl}/status`;
const publicEnvironment = {
  VITE_PUBLIC_FIREBASE_API_KEY: "component-test-key",
  VITE_PUBLIC_FIREBASE_AUTH_DOMAIN: "auth.test",
  VITE_PUBLIC_FIREBASE_PROJECT_ID: "component-test-project",
  VITE_PUBLIC_FIREBASE_APP_ID: "component-test-app",
  VITE_PUBLIC_API_ORIGIN: api,
};
const stored = { operationId: "11111111-1111-4111-8111-111111111111", operationSecret: "a".repeat(64) };
const readPending = (page) => page.evaluate(() => localStorage.getItem("patternly.accountDeletion.pending"));
let legalFixtureDirectory;
let server;
let browser;

test("on-page deletion stays off unless the public configuration is complete and safe", () => {
  const production = { ...publicEnvironment, VITE_PUBLIC_API_ORIGIN: "https://api.patternly.test" };
  assert.equal(resolveAccountDeletionConfig({}, false), null);
  assert.equal(resolveAccountDeletionConfig({ ...production, VITE_PUBLIC_FIREBASE_APP_ID: "" }, false), null);
  assert.equal(resolveAccountDeletionConfig({ ...production, VITE_PUBLIC_API_ORIGIN: "http://api.patternly.test" }, false), null);
  assert.equal(resolveAccountDeletionConfig(publicEnvironment, false), null, "a local API is accepted only in development");
  assert.equal(resolveAccountDeletionConfig({ ...production, VITE_PUBLIC_AUTH_EMULATOR_ORIGIN: "http://127.0.0.1:9099" }, false), null);
  assert.equal(resolveAccountDeletionConfig(production, false).appleSignIn, false);
  assert.equal(resolveAccountDeletionConfig({ ...production, VITE_PUBLIC_APPLE_SIGN_IN: "true" }, false).appleSignIn, true);
  assert.equal(resolveAccountDeletionConfig({ ...publicEnvironment, VITE_PUBLIC_AUTH_EMULATOR_ORIGIN: "http://127.0.0.1:9099" }, true).apiOrigin, api);
});

before(async () => {
  const legalArtifact = createAppProducedPublicLegalTestArtifact();
  legalFixtureDirectory = mkdtempSync(resolve(tmpdir(), "patternly-account-deletion-legal-"));
  const legalFixturePath = resolve(legalFixtureDirectory, "public-legal.json");
  writeFileSync(legalFixturePath, `${JSON.stringify(legalArtifact, null, 2)}\n`);
  process.env.PATTERNLY_PUBLIC_LEGAL_ARTIFACT_PATH = legalFixturePath;
  process.env.PATTERNLY_PUBLIC_LEGAL_EXPECTED_FINGERPRINT = legalArtifact.sourceFingerprint;
  const resolvedViteConfig = viteConfig({ command: "serve", mode: "local-test", isSsrBuild: false, isPreview: false });
  server = await createServer({
    ...resolvedViteConfig, configFile: false, root,
    cacheDir: resolve(legalFixtureDirectory, "vite-cache"),
    server: { host: "127.0.0.1", port, strictPort: true },
    resolve: { alias: {
      "firebase/app": resolve(root, "scripts/admin-behavior/firebase-app.mjs"),
      "firebase/auth": resolve(root, "scripts/account-deletion/firebase-auth.mjs"),
    } },
    define: { ...resolvedViteConfig.define, ...Object.fromEntries(Object.entries(publicEnvironment).map(([key, value]) => [`import.meta.env.${key}`, JSON.stringify(value)])) },
  });
  await server.listen();
  browser = await chromium.launch({ headless: true,
    ...(process.env.PATTERNLY_TEST_BROWSER_EXECUTABLE_PATH ? { executablePath: process.env.PATTERNLY_TEST_BROWSER_EXECUTABLE_PATH } : {}),
  });
});
after(async () => {
  await browser?.close();
  await server?.close();
  if (legalFixtureDirectory) rmSync(legalFixtureDirectory, { recursive: true, force: true });
});

// Opens the page with the API answered by `answers` ({ deletion, status }: [status, body] or a function of the request).
async function openPage(t, answers, initialPending = null) {
  const context = await browser.newContext();
  t.after(() => context.close());
  const requests = [];
  await context.route(`${api}/**`, async (route) => {
    const request = route.request();
    const kind = request.url() === deletionUrl ? "deletion" : request.url() === statusUrl ? "status" : "other";
    requests.push({ kind, authorization: await request.headerValue("authorization"), body: request.postDataJSON() });
    const [status, body] = answers[kind] ?? [500, { error: { code: "unexpected_request" } }];
    await route.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": origin }, body: JSON.stringify(body) });
  });
  if (initialPending) await context.addInitScript((value) => localStorage.setItem("patternly.accountDeletion.pending", JSON.stringify(value)), initialPending);
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  await page.goto(`${origin}/account-deletion.html`);
  return { page, requests };
}
async function signIn(page, password = "correct") {
  await page.getByLabel("Email address").fill("learner@example.test");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

test("the account is deleted only after sign-in and an explicit confirmation", async (t) => {
  const { page, requests } = await openPage(t, { deletion: [200, { status: "deleted", operationId: "ignored", proofId: "proof_component_test_0000000001" }] });
  await signIn(page, "wrong");
  await expect(page.getByText("The email address or password is incorrect.")).toBeVisible();
  await signIn(page);
  await expect(page.getByText("learner@example.test")).toBeVisible();
  const deleteButton = page.getByRole("button", { name: "Delete my account" });
  await expect(deleteButton).toBeDisabled();
  assert.equal(requests.length, 0);
  await page.getByRole("checkbox").check();
  await deleteButton.click();
  await expect(page.getByText("Your Patternly account has been deleted.")).toBeVisible();
  await expect(page.getByText("proof_component_test_0000000001")).toBeVisible();
  assert.equal(requests.length, 1);
  assert.equal(requests[0].authorization, "Bearer token:learner@example.test");
  assert.match(requests[0].body.operationId, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u);
  assert.match(requests[0].body.operationSecret, /^[a-f0-9]{64}$/u);
  assert.equal(await readPending(page), null);
  const control = await page.evaluate(() => ({ ...globalThis.accountDeletionTestAuth }));
  assert.equal(control.persistence, "memory");
  assert.ok(control.signOuts >= 1);
});

test("a sign-in the backend finds too old returns to sign-in without deleting", async (t) => {
  const { page } = await openPage(t, { deletion: [401, { error: { code: "recent_reauthentication_required" } }] });
  await signIn(page);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Delete my account" }).click();
  await expect(page.getByText("For your security, sign in again and confirm the deletion within 5 minutes.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
  assert.equal(await readPending(page), null);
});

test("an interrupted deletion is finished through the status route, also after a reload", async (t) => {
  const complete = [200, { status: "complete", operationId: stored.operationId, proofId: "proof_component_test_0000000002" }];
  const first = await openPage(t, { deletion: [503, { error: { code: "remote_deletion_pending" } }], status: complete });
  await signIn(first.page);
  await first.page.getByRole("checkbox").check();
  await first.page.getByRole("button", { name: "Delete my account" }).click();
  await expect(first.page.getByText("Your Patternly account has been deleted.")).toBeVisible();
  assert.deepEqual(first.requests.map((request) => request.kind), ["deletion", "status"]);
  assert.deepEqual(first.requests[1].body, first.requests[0].body);
  assert.equal(first.requests[1].authorization, null);

  const reloaded = await openPage(t, { status: complete }, stored);
  await expect(reloaded.page.getByText("proof_component_test_0000000002")).toBeVisible();
  // Nothing but status checks of the stored operation (React StrictMode repeats the first one on the dev server).
  assert.ok(reloaded.requests.length >= 1);
  for (const request of reloaded.requests) assert.deepEqual(request, { kind: "status", authorization: null, body: stored });
  assert.equal(await readPending(reloaded.page), null);
});

test("a popup sign-in that only just created a Firebase user removes it again", async (t) => {
  const { page, requests } = await openPage(t, {});
  const google = page.getByRole("button", { name: "Sign in with Google" });
  await expect(google).toBeEnabled();
  await expect(page.getByRole("button", { name: "Sign in with Apple" })).toHaveCount(0);
  await page.evaluate(() => { globalThis.accountDeletionTestAuth.isNewUser = true; });
  await google.click();
  await expect(page.getByText("No Patternly account uses this sign-in.")).toBeVisible();
  assert.deepEqual(await page.evaluate(() => globalThis.accountDeletionTestAuth.deletedUsers), ["popup-user@example.test"]);
  assert.equal(requests.length, 0);
});
