// Controlled browser tests of the real React component. Firebase aliases live only here.
// Real SDK/Auth Emulator/API/Firestore integration is a separate acceptance check.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { test, before, after } from "node:test";
import { createServer } from "vite";
import { chromium, expect } from "playwright/test";
import viteConfig from "../vite.config.js";
import { createAppProducedPublicLegalTestArtifact } from "./publicLegalTestArtifact.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const port = Number(process.env.ADMIN_BEHAVIOR_PORT || 25188);
const origin = `http://127.0.0.1:${port}`;
const api = "http://127.0.0.1:28080";
let legalFixtureDirectory;
let server;
let browser;
const entry = (status = "open", id = "11111111-1111-4111-8111-111111111111") => ({
  clientSubmissionId: id, itemId: "test-question", trackId: "test-track",
  reason: "other", description: "Opis zgłoszenia do testu komponentu.", status,
  createdAt: "2026-09-03T08:00:00Z", context: {},
});
const privacyEntry = (status = "received", revision = 0) => ({ requestId: "pr_11111111-1111-4111-8111-111111111111", right: "access", channel: "account", status, outcome: status === "fulfilled" ? "fulfilled" : null, receivedAt: "2026-09-03T08:00:00Z", deadlineAt: "2026-10-03T08:00:00Z", deliveredAt: status === "fulfilled" ? "2026-09-04T08:00:00Z" : null, revision, extendedAt: null, extensionNoticeStatus: null, narrative: "Proszę o kopię danych", reportSubmissionIds: [], reason: null, executionEvidence: null, responseAvailableUntil: null, subjectVerified: true });
const legalEntry = (overrides = {}) => ({ requestId: "lr_11111111-1111-4111-8111-111111111111", kind: "complaint", status: "received", receivedAt: "2026-09-03T08:00:00Z", responseDueAt: "2026-09-17T08:00:00Z", answeredAt: null, retentionUntil: null, response: null, legalHold: false, revision: 0, ...overrides });
const incidentEntry = (overrides = {}) => ({ incidentId: "si_11111111-1111-4111-8111-111111111111", classification: "triage", authorityDecision: "undecided", authorityDeliveryStatus: "not_started", subjectDecision: "undecided", subjectNotificationStatus: "not_started", awarenessAt: null, authorityDeadlineAt: null, closedAt: null, revision: 0, legalHold: false, nextAction: "acknowledge_awareness", ...overrides });
const incidentAssessment = (overrides = {}) => ({ details: "Poufny opis: recipient@example.com; wewnętrzna ocena.", detectedAt: "2026-09-03T07:00:00Z", occurredAt: "2026-09-03T06:30:00Z", categories: "Dane konta", dataSubjectCount: "2", recordCount: "4", specialData: false, confidentialityImpact: "Niski", integrityImpact: "Brak", availabilityImpact: "Brak", consequences: "Weryfikacja", likelihood: "Niskie", severity: "Niska", containment: "Dostęp ograniczony", remediation: "Dane zweryfikowane", prevention: "Monitoring", postmortem: "Przegląd zakończony", ...overrides });
const incidentDetails = (overrides = {}) => {
  const details = overrides.details ?? overrides.assessment?.details ?? "Poufny opis: recipient@example.com; wewnętrzna ocena.";
  return { ...incidentEntry(), title: "Roboczy tytuł incydentu", details, assessmentVersion: 1, createdAt: "2026-09-03T08:00:00Z", updatedAt: "2026-09-03T09:00:00Z", authorityExportVersion: null, authorityReason: null, subjectReason: null, authoritySubmissionReference: null, preparedRecipients: [], subjectNotifications: [], auditHistory: [{ event: "incident_created", actorPseudonym: "a".repeat(32), at: "2026-09-03T08:00:00Z", revision: null, assessmentVersion: null, snapshot: null }], ...overrides, details, assessment: incidentAssessment({ details, ...(overrides.assessment || {}) }) };
};

// Test-only exports exercise the real form and its former lookup statements with
// identical React/DOM work. Production exports and lifecycle stay unchanged.
const notificationLookupFixturePlugin = {
  name: "notification-lookup-fixture",
  enforce: "pre",
  transform(code, id) {
    if (!id.endsWith("/src/components/SecurityIncidentsPanel.jsx")) return;
    const start = code.indexOf("function SubjectNotificationForms(");
    const end = code.indexOf("\nfunction AssessmentSummary(", start);
    assert.ok(start > 0 && end > start);
    let legacy = code.slice(start, end).replace("function SubjectNotificationForms(", "function LegacySubjectNotificationForms(");
    const indexStart = legacy.indexOf("  const notificationsByRecipient = new Map();");
    const indexEnd = legacy.indexOf("  return <>", indexStart);
    assert.ok(indexStart > 0 && indexEnd > indexStart);
    legacy = legacy.slice(0, indexStart) + legacy.slice(indexEnd);
    const indexedNotification = "notificationsByRecipient.get(recipient.recipientPseudonym)?.get(recipient.snapshotVersion)";
    const indexedPending = "pendingEffects.has(`subject-notification:${recipient.recipientPseudonym}:${recipient.snapshotVersion}`)";
    assert.ok(legacy.includes(indexedNotification) && legacy.includes(indexedPending));
    legacy = legacy.replace(indexedNotification, "selected.subjectNotifications.find((entry) => entry.recipientPseudonym === recipient.recipientPseudonym && entry.snapshotVersion === recipient.snapshotVersion)")
      .replace(indexedPending, "pendingAdminOperations(\"security-incidents\", securityResource(selected.incidentId)).some((operation) => operation.effect === `subject-notification:${recipient.recipientPseudonym}:${recipient.snapshotVersion}`)");
    return code.replace("pendingAdminOperations, requestAdminJson", "pendingAdminOperations as readPendingAdminOperations, requestAdminJson") + `
${legacy}
import { createElement as fixtureElement } from "react";
import { createRoot as fixtureCreateRoot } from "react-dom/client";
import { flushSync as fixtureFlushSync } from "react-dom";
let fixtureRoot;
let fixturePendingKeys = [];
function pendingAdminOperations(...args) {
  const operations = readPendingAdminOperations(...args);
  const counts = window.notificationLookupCounts;
  if (!counts) return operations;
  counts.pendingReads += 1;
  return operations.map((operation) => new Proxy(operation, { get(target, key) {
    if (key === "effect") counts.pendingEffectInspections += 1;
    return target[key];
  } }));
}
export function renderNotificationFixture(props, pending, legacy = false) {
  if (pending !== null) {
    for (const key of fixturePendingKeys) clearAdminOperation(key);
    fixturePendingKeys = pending.map(markAdminOperationPending);
  }
  let container = document.getElementById("notification-lookup-fixture");
  if (!container) {
    container = document.createElement("div");
    container.id = "notification-lookup-fixture";
    document.body.replaceChildren(container);
    fixtureRoot = fixtureCreateRoot(container);
  }
  const counts = { notificationFindInspections: 0, notificationIndexEntries: 0, pendingReads: 0, pendingEffectInspections: 0 };
  const notifications = props.selected.subjectNotifications;
  const countedNotifications = new Proxy(notifications, { get(target, key) {
    if (key === "find") return (predicate) => target.find((...args) => {
      counts.notificationFindInspections += 1;
      return predicate(...args);
    });
    if (key === Symbol.iterator) return function* () {
      for (const entry of target) { counts.notificationIndexEntries += 1; yield entry; }
    };
    return Reflect.get(target, key);
  } });
  window.notificationLookupCounts = counts;
  try {
    fixtureFlushSync(() => fixtureRoot.render(fixtureElement(legacy ? LegacySubjectNotificationForms : SubjectNotificationForms, {
      ...props, selected: { ...props.selected, subjectNotifications: countedNotifications },
      act: () => { throw new Error("fixture_must_not_send"); },
    })));
  } finally { delete window.notificationLookupCounts; }
  return {
    buttons: [...container.querySelectorAll('.admin-action-row button')].map((button) => ({ text: button.textContent, disabled: button.disabled })),
    recoveryForms: [...container.querySelectorAll('form')].filter((form) => form.textContent.includes("Wyjaśnij nieznany wynik")).length,
    history: container.querySelector('.admin-incident-history-notifications')?.textContent || "",
    counts,
  };
}
`;
  },
};
const inspectionQuestions = [
  {
    id: "choice-inspection",
    prompt: "Which choice preserves the ordering contract?",
    interaction: {
      type: "choice", selectionMode: "single",
      options: [
        { id: "stable", text: "Keep first appearance order." },
        { id: "sorted", text: "Sort the distinct values." },
        { id: "unchanged", text: "Keep every input occurrence." },
      ],
      acceptedOptionIds: ["stable"],
    },
    feedback: {
      reason: "The output contract preserves first appearance order while removing repeats.",
      details: { blocks: [{ type: "paragraph", text: "The accepted choice follows the declared postcondition." }] },
      wrongOptionExplanationsByOptionId: {
        sorted: "Sorting changes the required first appearance order.",
        unchanged: "Keeping every occurrence does not remove duplicates.",
      },
    },
  },
  {
    id: "ordering-id-inspection",
    prompt: "What is the canonical evidence sequence?",
    interaction: {
      type: "ordering",
      elements: [
        { id: "compare", text: "Compare the result with the postcondition." },
        { id: "state", text: "State the required contract." },
        { id: "counterexample", text: "Construct a counterexample." },
      ],
      canonicalOrder: ["state", "counterexample", "compare"],
      scoringMethod: "adjacent_relations",
    },
    feedback: {
      reason: "The contract is stated before a counterexample tests it.",
      details: { blocks: [{ type: "ordered_list", items: ["State the contract.", "Test the boundary."] }] },
      richInteraction: {
        wrongElementExplanationsByElementId: {
          state: "Without the contract, later evidence has no reference point.",
          counterexample: "A counterexample belongs after the contract is explicit.",
          compare: "Comparison is meaningful only after the boundary is tested.",
        },
        brokenRelationExplanationsByRelationId: {
          "state->counterexample": "Testing before stating the contract loses the required boundary.",
        },
      },
    },
  },
  {
    id: "ordering-element-id-inspection",
    prompt: "How should a rollout sequence be ordered?",
    interaction: {
      type: "ordering",
      elements: [
        { elementId: "retire", text: "Retire the old path after evidence." },
        { elementId: "measure", text: "Measure the current contract." },
        { elementId: "stage", text: "Stage the new representation." },
      ],
      canonicalOrder: ["measure", "stage", "retire"],
      scoringMethod: "adjacent_relations",
    },
    feedback: {
      reason: "A rollout starts with evidence and retires the old path last.",
      details: { blocks: [{ type: "paragraph", text: "Mixed versions need an observable migration path." }] },
      richInteraction: {
        wrongElementExplanationsByElementId: {
          retire: "Retiring before migration evidence can strand existing consumers.",
        },
      },
    },
  },
  {
    id: "ordering-unavailable-order-inspection",
    prompt: "Which rollout elements are declared?",
    interaction: {
      type: "ordering",
      elements: [
        { elementId: "measure", text: "Measure the current contract." },
        { elementId: "stage", text: "Stage the new representation." },
      ],
      scoringMethod: "adjacent_relations",
    },
    feedback: {
      reason: "The published question does not declare its canonical order.",
      richInteraction: {
        wrongElementExplanationsByElementId: {
          stage: "Staging without evidence leaves the rollout ungrounded.",
        },
      },
    },
  },
  {
    id: "complexity-inspection",
    prompt: "What is the complexity of the distinct-value scan?",
    interaction: {
      type: "complexity",
      checkedDimensions: ["time", "auxiliary_space", "output_space"],
      availableValuesByDimension: {
        time: ["O(1)", "O(n)", "O(n log n)"],
        auxiliary_space: ["O(1)", "O(k)", "O(n)"],
        output_space: ["O(1)", "O(k)", "O(n)"],
      },
      acceptedValuesByDimension: { time: ["O(n)"], auxiliary_space: ["O(k)"], output_space: ["O(k)"] },
      normalizedAliasesByDimension: { time: { linear: "O(n)" }, auxiliary_space: { distinct: "O(k)" }, output_space: { distinct: "O(k)" } },
      maxPoints: 3,
    },
    feedback: {
      reason: "Each occurrence is inspected once and k distinct values are retained.",
      details: { blocks: [{ type: "bullet_list", items: ["The scan is linear.", "Retained state scales with k."] }] },
    },
  },
  {
    id: "decision-matrix-inspection",
    prompt: "Which design choices preserve the interaction contract?",
    interaction: {
      type: "decision_matrix",
      dimensions: [
        {
          dimensionId: "semantics", label: "Control semantics",
          values: [
            { valueId: "native", text: "Use native semantics." },
            { valueId: "visual", text: "Style a generic element." },
          ],
          acceptedValueIds: ["native"],
        },
        {
          dimensionId: "state", label: "Dynamic state",
          values: [
            { valueId: "announced", text: "Announce meaningful state changes." },
            { valueId: "color", text: "Use color as the only signal." },
          ],
          acceptedValueIds: ["announced"],
        },
      ],
      scoringMethod: "dimension_exact",
    },
    feedback: {
      reason: "The interface keeps semantics and state changes observable.",
      details: { blocks: [{ type: "callout", kind: "decision_rule", title: "Decision rule", text: "Keep each requirement at the owner that can enforce it." }] },
      richInteraction: {
        wrongValueExplanationsByDimensionIdAndValueId: {
          "semantics|visual": "Visual styling does not provide the promised control contract.",
          "state|color": "Color alone does not expose dynamic state to every user.",
        },
        omittedCorrectValueExplanationsByDimensionId: {
          semantics: "Without native semantics, the control loses its accessible name and behavior.",
        },
      },
    },
  },
];

before(async () => {
  const legalArtifact = createAppProducedPublicLegalTestArtifact();
  legalFixtureDirectory = mkdtempSync(resolve(tmpdir(), "patternly-admin-behavior-legal-"));
  const legalFixturePath = resolve(legalFixtureDirectory, "public-legal.json");
  writeFileSync(legalFixturePath, `${JSON.stringify(legalArtifact, null, 2)}\n`);
  process.env.PATTERNLY_PUBLIC_LEGAL_ARTIFACT_PATH = legalFixturePath;
  process.env.PATTERNLY_PUBLIC_LEGAL_EXPECTED_FINGERPRINT = legalArtifact.sourceFingerprint;
  const resolvedViteConfig = typeof viteConfig === "function"
    ? viteConfig({ command: "serve", mode: "local-test", isSsrBuild: false, isPreview: false })
    : viteConfig;
  server = await createServer({
    ...resolvedViteConfig, configFile: false, root,
    cacheDir: resolve(legalFixtureDirectory, "vite-cache"),
    plugins: [...(resolvedViteConfig.plugins || []), notificationLookupFixturePlugin],
    server: { host: "127.0.0.1", port, strictPort: true },
    resolve: { alias: {
      "firebase/app": resolve(root, "scripts/admin-behavior/firebase-app.mjs"),
      "firebase/auth": resolve(root, "scripts/admin-behavior/firebase-auth.mjs"),
    } },
    define: Object.fromEntries(Object.entries({
      VITE_ADMIN_FIREBASE_API_KEY: "component-test-key",
      VITE_ADMIN_FIREBASE_AUTH_DOMAIN: "auth.test",
      VITE_ADMIN_FIREBASE_PROJECT_ID: "demo-patternly-admin",
      VITE_ADMIN_FIREBASE_APP_ID: "component-test-app",
      VITE_ADMIN_API_ORIGIN: api,
      VITE_ADMIN_AUTH_EMULATOR_ORIGIN: "http://127.0.0.1:29199",
    }).map(([key, value]) => [`import.meta.env.${key}`, JSON.stringify(value)])),
  });
  await server.listen();
  browser = await chromium.launch({ headless: true,
    ...(process.env.ADMIN_BROWSER_EXECUTABLE ? { executablePath: process.env.ADMIN_BROWSER_EXECUTABLE } : {}),
  });
});
after(async () => {
  await browser?.close();
  await server?.close();
  if (legalFixtureDirectory) rmSync(legalFixtureDirectory, { recursive: true, force: true });
});

const planFixture = () => {
  const statuses = ["zamkniete", "w_toku", "gotowe", "zaplanowane", "zablokowane", "czeka_decyzja", "odroczone"];
  return {
    updated: "2026-12-09", source: "plan roboczy", note: "Widok planu.",
    stages: [{ id: "S0", name: "Teraz: praca ciągła", order: 0, desc: "Jakość pytań." }, { id: "S1", name: "Program UI (po przeglądzie)", order: 1, desc: "Zadania UI." }],
    families: [{ id: "UI", name: "Program UI", desc: "Ekrany." }, { id: "AND", name: "Android", desc: "Wydanie." }, { id: "DOC", name: "Dokumenty", desc: "Prawne." }, { id: "QST", name: "Pytania", desc: "Jakość." }],
    items: Array.from({ length: 14 }, (_, index) => ({
      id: `T-${index + 1}`, title: `Pozycja ${index + 1}`, family: ["UI", "AND", "DOC", "QST"][index % 4], stage: index % 2 ? "S1" : "S0",
      status: statuses[index % statuses.length], blocker: index % 7 === 4 ? "Czeka na konto sklepu" : "", depends_on: index ? [`T-${index}`] : [], note: "", ref: "",
    })),
    decisions: [{ id: "O1", question: "Konto sklepu", blocks: "T-5", status: "otwarta", rec: "Opcja A", source: "plan" }],
    blockers: [{ id: "B1", text: "Brak konta", blocks: "T-5", who: "właściciel", status: "otwarty", source: "plan" }],
    portions: [{ id: "0", name: "Błędy", wave: 1, thread: 1, depends_on: [], goal: "Poprawność danych." }],
    log: [{ date: "2026-12-09", text: "Wpis w dzienniku." }],
  };
};

async function screen(t) {
  const context = await browser.newContext();
  t.after(() => context.close());
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  page.on("pageerror", (error) => t.diagnostic(error.message));
  const state = { plan: planFixture(), reports: [entry()], privacy: [], legal: [], incidents: [], incidentDetails: {}, requests: [], handler: null };
  await page.route(`${api}/**`, async (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204 });
    if (new URL(request.url()).pathname === "/v1/admin/overview") return route.fulfill({ json: {
      content: { publishedTracks: 1, questionCount: 2, tracks: [{ trackId: "test-track", version: "v1", questionCount: 2 }] },
      reports: { open: 1 }, questionBank: { status: "available" }, usage: { accounts: 7, progressRecords: 12, trainingAttempts: 9, reviewQueueEntries: 3 },
    } });
    if (new URL(request.url()).pathname === "/v1/admin/questions") {
      const q = new URL(request.url()).searchParams.get("q");
      const questions = q === "missing" ? [] : q === "rich" ? inspectionQuestions : [{ id: "question-1", prompt: "Which choice preserves ordering?", interaction: { type: "choice", options: [{ id: "a", text: "Stable sort" }], acceptedOptionIds: ["a"] }, feedback: { reason: "Equal elements retain their order." } }];
      return route.fulfill({ json: { total: questions.length, page: 1, pageSize: 25,
        questions,
      } });
    }
    if (new URL(request.url()).pathname === "/v1/admin/program-plan") {
      state.planRequests = [...(state.planRequests ?? []), request.headers().authorization];
      if (state.plan === null) return route.fulfill({ status: 503, json: { error: { code: "program_plan_unavailable" } } });
      if (state.plan === "error") return route.fulfill({ status: 500, json: { error: { code: "internal_error" } } });
      return route.fulfill({ json: state.plan });
    }
    state.requests.push({ method: request.method(), path: new URL(request.url()).pathname, token: request.headers().authorization, body: request.postDataJSON() });
    if (state.handler && await state.handler(route)) return;
    const path = new URL(request.url()).pathname;
    if (path === "/v1/admin/privacy-requests" && request.method() === "GET") return route.fulfill({ json: { requests: state.privacy } });
    if (path.startsWith("/v1/admin/privacy-requests/") && request.method() === "GET") return route.fulfill({ json: { request: state.privacy[0] } });
    if (path.startsWith("/v1/admin/privacy-requests/") && request.method() === "PATCH") {
      const action = request.postDataJSON().action;
      const current = state.privacy[0];
      const updated = { ...current, revision: current.revision + 1, status: action === "start_review" ? "in_review" : action === "execute_export" ? "response_ready" : current.status, outcome: action === "execute_export" ? "fulfilled" : current.outcome };
      state.privacy = [updated];
      return route.fulfill({ json: { request: updated } });
    }
    if (path === "/v1/admin/legal-requests" && request.method() === "GET") return route.fulfill({ json: { requests: state.legal } });
    if (path.startsWith("/v1/admin/legal-requests/") && request.method() === "GET") return route.fulfill({ json: { request: { ...state.legal[0], email: "customer@example.test", narrative: "Proszę o odpowiedź w sprawie subskrypcji.", transactionId: "transaction-123" } } });
    if (path.startsWith("/v1/admin/legal-requests/") && request.method() === "PATCH") {
      const action = request.postDataJSON();
      const current = state.legal[0];
      const updated = {
        ...current,
        revision: current.revision + 1,
        status: action.action === "start_review" ? "in_review" : action.action === "answer" ? "answered" : action.action === "close" ? "closed" : current.status,
        response: action.action === "answer" ? action.response : current.response,
        answeredAt: action.action === "answer" ? "2026-09-04T08:00:00Z" : current.answeredAt,
        retentionUntil: action.action === "close" ? "2032-09-04T08:00:00Z" : current.retentionUntil,
        legalHold: action.action === "set_legal_hold" ? action.active : current.legalHold,
      };
      state.legal = [updated];
      return route.fulfill({ json: { request: updated } });
    }
    if (path === "/v1/admin/security-incidents" && request.method() === "GET") return route.fulfill({ json: { incidents: state.incidents } });
    if (path === "/v1/admin/security-incidents" && request.method() === "POST") {
      const created = incidentDetails({ incidentId: "si_22222222-2222-4222-8222-222222222222", title: request.postDataJSON().title, details: request.postDataJSON().details });
      state.incidentDetails[created.incidentId] = created;
      state.incidents = [incidentEntry({ incidentId: created.incidentId, nextAction: created.nextAction }), ...state.incidents];
      return route.fulfill({ status: 201, json: { incident: created } });
    }
    if (path.startsWith("/v1/admin/security-incidents/") && request.method() === "GET") {
      if (path.includes("/authority-exports/")) return route.fulfill({ json: { payload: JSON.stringify({ exact: true, version: 1 }), digest: "d".repeat(43), version: 1 } });
      const incidentId = decodeURIComponent(path.split("/").at(-1));
      const incident = state.incidentDetails[incidentId] || incidentDetails(state.incidents.find((item) => item.incidentId === incidentId));
      return route.fulfill({ json: { incident } });
    }
    if (path.startsWith("/v1/admin/security-incidents/") && request.method() === "PATCH") {
      const incidentId = decodeURIComponent(path.split("/").at(-1));
      const current = state.incidentDetails[incidentId] || incidentDetails(state.incidents.find((item) => item.incidentId === incidentId));
      const action = request.postDataJSON();
      let updated = { ...current, revision: current.revision + 1 };
      if (action.action === "acknowledge_awareness") updated = { ...updated, awarenessAt: "2026-09-07T08:00:00Z", authorityDeadlineAt: "2026-09-10T08:00:00Z", nextAction: "classify" };
      if (action.action === "classify") updated = { ...updated, classification: action.classification, nextAction: "decide_authority" };
      if (action.action === "decide_authority") updated = { ...updated, authorityDecision: action.decision, authorityReason: action.reason, nextAction: action.decision === "required" ? "prepare_authority_export" : "decide_subject" };
      if (action.action === "decide_subject") updated = { ...updated, subjectDecision: action.decision, subjectReason: action.reason, nextAction: action.decision === "required" ? "prepare_subject_notification" : "close" };
      if (action.action === "prepare_subject_notification") updated = { ...updated, subjectNotificationStatus: "prepared", preparedRecipients: action.recipients.map((_, index) => ({ recipientPseudonym: `recipient-${String(index).padStart(16, "0")}`, snapshotVersion: 1 })), nextAction: "send_subject_notification" };
      state.incidentDetails[incidentId] = updated;
      state.incidents = state.incidents.map((item) => item.incidentId === incidentId ? incidentEntry({ incidentId, classification: updated.classification, authorityDecision: updated.authorityDecision, authorityDeliveryStatus: updated.authorityDeliveryStatus, subjectDecision: updated.subjectDecision, subjectNotificationStatus: updated.subjectNotificationStatus, awarenessAt: updated.awarenessAt, authorityDeadlineAt: updated.authorityDeadlineAt, closedAt: updated.closedAt, revision: updated.revision, legalHold: updated.legalHold, nextAction: updated.nextAction }) : item);
      return route.fulfill({ json: { incident: updated } });
    }
    if (request.method() === "GET") return route.fulfill({ json: { reports: state.reports } });
    const report = entry(request.postDataJSON().status);
    state.reports = report.status === "closed" ? [] : [report];
    await route.fulfill({ json: { report } });
  });
  await page.goto(`${origin}/admin`);
  await expect(page.getByLabel("Adres e-mail")).toBeVisible();
  const login = async () => {
    await page.getByLabel("Adres e-mail").fill("admin@example.test");
    await page.getByLabel("Hasło").fill("test-password");
    await page.getByRole("button", { name: "Zaloguj się", exact: true }).click();
  };
  const ready = async () => {
    await page.getByRole("button", { name: /^Zgłoszenia/ }).click();
    await expect(page.getByRole("button", { name: "Rozpocznij analizę" })).toBeEnabled();
  };
  return { page, state, login, ready };
}

test("full cycle and callback-before-promise login/logout clear credentials", async (t) => {
  const { page, state, login, ready } = await screen(t);
  await login(); await ready();
  for (const label of ["Rozpocznij analizę", "Oznacz jako rozwiązane", "Zamknij zgłoszenie"]) {
    await page.getByRole("button", { name: label }).click();
  }
  await expect(page.locator(".admin-report")).toHaveCount(0);
  assert.equal(state.requests.filter((r) => r.method === "PATCH").length, 3);
  await page.getByRole("button", { name: "Wyloguj się" }).click();
  await expect(page.getByText("Wylogowano.", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Adres e-mail")).toHaveValue("");
  await expect(page.getByLabel("Hasło")).toHaveValue("");
});

test("privacy queue opens details and runs only the server-owned export executor", async (t) => {
  const { page, state, login, ready } = await screen(t);
  await login(); await ready();
  state.privacy = [privacyEntry()];
  await page.getByRole("button", { name: "Odśwież wnioski" }).click();
  await page.getByRole("button", { name: "Otwórz szczegóły" }).click();
  await expect(page.getByText("Proszę o kopię danych")).toBeVisible();
  await page.getByRole("button", { name: "Rozpocznij analizę" }).last().click();
  await page.getByRole("button", { name: "Wykonaj bezpieczny eksport" }).click();
  await expect.poll(() => state.requests.filter((request) => request.method === "PATCH" && request.path.startsWith("/v1/admin/privacy-requests/")).map((request) => request.body.action)).toEqual(["start_review", "execute_export"]);
  assert.equal(state.privacy[0].status, "response_ready");
  const actions = state.requests.filter((request) => request.method === "PATCH");
  assert.equal(actions.length, 2);
});

// CH-04: controlled HTTP payloads exercise the actual mounted panel.
const invalidPrivacyListFields = [
  { requestId: "" }, { right: "toString" }, { right: "__proto__" }, { status: "constructor" },
  { revision: -1 }, { revision: 0.5 }, { revision: Number.MAX_SAFE_INTEGER + 1 },
  { channel: "other" }, { receivedAt: null }, { deadlineAt: "invalid" },
  { deadlineAt: "2026-02-30T08:00:00Z" }, { deliveredAt: 17 },
  { extendedAt: "invalid" }, { outcome: "constructor" }, { channel: undefined }, { outcome: undefined },
];
const invalidPrivacyDetailFields = [
  { reportSubmissionIds: 17 }, { reportSubmissionIds: [17] }, { reportSubmissionIds: null },
  { narrative: {} }, { reason: false }, { executionEvidence: 17 },
  { responseAvailableUntil: "invalid" }, { subjectVerified: "true" },
  { extensionNoticeStatus: "constructor" },
  ...["reportSubmissionIds", "narrative", "reason", "executionEvidence", "responseAvailableUntil", "subjectVerified", "extensionNoticeStatus"].map((key) => ({ [key]: undefined })),
];

test("CH-04 privacy list rejects malformed wire fields without rendering actions", async (t) => {
  const { page, state, login } = await screen(t);
  const errors = []; page.on("pageerror", (error) => errors.push(error.message));
  await login();
  const panel = page.locator(".admin-privacy-queue");
  for (const fields of invalidPrivacyListFields) {
    state.privacy = [{ ...privacyEntry(), ...fields }];
    await panel.getByRole("button", { name: "Odśwież wnioski" }).click();
    await expect(panel.getByText("Otrzymano nieprawidłową kolejkę.")).toBeVisible();
    await expect(panel.getByRole("button", { name: "Otwórz szczegóły" })).toHaveCount(0);
  }
  assert.equal(state.requests.filter((r) => r.method === "PATCH").length, 0);
  assert.deepEqual(errors, []);
});

test("CH-04 privacy detail rejects malformed or wrong-identity payloads and clears prior actions", async (t) => {
  const { page, state, login } = await screen(t);
  const errors = []; page.on("pageerror", (error) => errors.push(error.message));
  await login();
  const panel = page.locator(".admin-privacy-queue");
  state.privacy = [privacyEntry()];
  await panel.getByRole("button", { name: "Odśwież wnioski" }).click();
  for (const fields of [...invalidPrivacyListFields, ...invalidPrivacyDetailFields, { requestId: "different-request" }]) {
    state.handler = null;
    await panel.getByRole("button", { name: "Otwórz szczegóły" }).click();
    await expect(panel.getByRole("region", { name: "Szczegóły wniosku" })).toBeVisible();
    state.handler = async (route) => {
      if (route.request().method() !== "GET" || !new URL(route.request().url()).pathname.startsWith("/v1/admin/privacy-requests/")) return false;
      await route.fulfill({ json: { request: { ...privacyEntry(), ...fields } } }); return true;
    };
    await panel.getByRole("button", { name: "Otwórz szczegóły" }).click();
    await expect(panel.getByText("Otrzymano nieprawidłowe szczegóły.")).toBeVisible();
    await expect(panel.getByRole("region", { name: "Szczegóły wniosku" })).toHaveCount(0);
  }
  assert.equal(state.requests.filter((r) => r.method === "PATCH").length, 0);
  assert.deepEqual(errors, []);
});

test("CH-04 malformed dispatched PATCH confirmation clears stale details and remains latched", async (t) => {
  const { page, state, login } = await screen(t);
  const errors = []; page.on("pageerror", (error) => errors.push(error.message));
  await login();
  const panel = page.locator(".admin-privacy-queue");
  const malformedConfirmations = [...invalidPrivacyListFields, ...invalidPrivacyDetailFields, { requestId: "different-request" }];
  for (const [index, fields] of malformedConfirmations.entries()) {
    // Use a distinct server resource for each malformed confirmation. Each
    // dispatched PATCH remains uncertain, so repeating the same resource
    // would correctly be blocked by the CH-05 latch.
    const requestId = `pr_11111111-1111-4111-8111-${String(index + 1).padStart(12, "0")}`;
    state.handler = null;
    state.privacy = [{ ...privacyEntry(), requestId, narrative: null }];
    await panel.getByRole("button", { name: "Odśwież wnioski" }).click();
    await panel.getByRole("button", { name: "Otwórz szczegóły" }).click();
    await expect(panel.getByText("Nie podano", { exact: true })).toBeVisible();
    state.handler = async (route) => {
      if (route.request().method() !== "PATCH" || new URL(route.request().url()).pathname !== `/v1/admin/privacy-requests/${requestId}`) return false;
      await route.fulfill({ json: { request: { ...privacyEntry("in_review", 1), requestId, ...fields } } }); return true;
    };
    const before = state.requests.filter((r) => r.method === "PATCH").length;
    await panel.getByRole("button", { name: "Rozpocznij analizę", exact: true }).click();
    await expect(panel.getByText(/Wynik zapisu jest niepewny/u)).toBeVisible();
    await expect(panel.getByRole("region", { name: "Szczegóły wniosku" })).toHaveCount(0);
    assert.equal(state.requests.filter((r) => r.method === "PATCH").length, before + 1);
    state.handler = null;
    await panel.getByRole("button", { name: "Odśwież wnioski" }).click();
    await panel.getByRole("button", { name: "Otwórz szczegóły" }).click();
    await expect(panel.getByRole("button", { name: "Rozpocznij analizę" })).toBeDisabled();
    assert.equal(state.requests.filter((r) => r.method === "PATCH").length, before + 1);
  }
  assert.deepEqual(errors, []);
});

test("CH-04 accepts producer-shaped minimal lists and canonical nullable/non-null detail states", async (t) => {
  const { page, state, login } = await screen(t);
  const errors = []; page.on("pageerror", (error) => errors.push(error.message));
  await login();
  const panel = page.locator(".admin-privacy-queue");
  const statuses = ["received", "identity_verification_required", "in_review", "response_ready", "fulfilled", "partially_fulfilled", "refused", "closed"];
  const rights = ["access", "rectification", "erasure", "restriction", "objection", "portability", "consent_withdrawal"];
  const notices = [null, "available_in_app", "pending", "delivered", "failed"];
  for (let index = 0; index < statuses.length; index += 1) {
    const full = { ...privacyEntry(statuses[index], index), right: rights[index % rights.length],
      channel: index % 2 ? "public" : "account", subjectVerified: index % 2 === 0,
      outcome: index >= 3 ? "fulfilled" : null, narrative: index % 2 ? "Opis szczegółów" : null,
      reason: index % 2 ? "Uzasadnienie" : null, executionEvidence: index % 2 ? "operator_refusal_decision" : null,
      responseAvailableUntil: index % 2 ? "2026-10-05T08:00:00.000Z" : null,
      extendedAt: index % 2 ? "2026-09-04T08:00:00.000Z" : null,
      deliveredAt: index >= 4 ? "2026-09-05T08:00:00.000Z" : null,
      reportSubmissionIds: ["11111111-1111-4111-8111-111111111111"], extensionNoticeStatus: notices[index % notices.length] };
    const keys = ["requestId", "right", "channel", "status", "outcome", "receivedAt", "deadlineAt", "deliveredAt", "extendedAt", "revision"];
    state.privacy = [Object.fromEntries(keys.map((key) => [key, full[key]]))];
    state.handler = async (route) => {
      if (route.request().method() !== "GET" || !new URL(route.request().url()).pathname.startsWith("/v1/admin/privacy-requests/")) return false;
      await route.fulfill({ json: { request: full } }); return true;
    };
    await panel.getByRole("button", { name: "Odśwież wnioski" }).click();
    await panel.getByRole("button", { name: "Otwórz szczegóły" }).click();
    await expect(panel.getByRole("region", { name: "Szczegóły wniosku" })).toBeVisible();
    await expect(panel.getByText(full.narrative || "Nie podano", { exact: true })).toBeVisible();
    await expect(panel.getByText(full.reportSubmissionIds[0], { exact: true })).toBeVisible();
  }
  assert.equal(state.requests.filter((r) => r.method === "PATCH").length, 0);
  assert.deepEqual(errors, []);
});

test("legal request queue performs the canonical consumer-case actions with revisions", async (t) => {
  const { page, state, login } = await screen(t);
  state.legal = [legalEntry({ kind: "complaint" })];
  await login();
  const queue = page.locator(".admin-legal-queue");
  await expect(queue.getByRole("heading", { name: "Reklamacja · Przyjęta", exact: true })).toBeVisible();
  await queue.getByRole("button", { name: "Otwórz sprawę" }).click();
  const detail = page.getByRole("region", { name: "Szczegóły sprawy konsumenckiej" });
  await expect(detail).toContainText("Proszę o odpowiedź w sprawie subskrypcji.");
  await detail.getByRole("button", { name: "Rozpocznij analizę" }).click();
  await detail.getByLabel("Odpowiedź dla klienta").fill("Odpowiedź dla klienta.");
  await detail.getByRole("button", { name: "Wyślij odpowiedź" }).click();
  await detail.getByRole("button", { name: "Zamknij sprawę" }).click();
  await expect(detail).toContainText("Zamknięta");
  await detail.getByLabel("Uzasadnienie blokady retencji").fill("Trwa postępowanie.");
  await detail.getByRole("button", { name: "Ustaw blokadę retencji" }).click();
  await expect(detail).toContainText("Aktywna");
  await detail.getByLabel("Uzasadnienie blokady retencji").fill("Postępowanie zakończone.");
  await detail.getByRole("button", { name: "Zwolnij blokadę retencji" }).click();
  await expect(detail).toContainText("Brak");
  const actions = state.requests.filter((item) => item.path.startsWith("/v1/admin/legal-requests/") && item.method === "PATCH");
  assert.deepEqual(actions.map((item) => item.body.action), ["start_review", "answer", "close", "set_legal_hold", "set_legal_hold"]);
  assert.deepEqual(actions.map((item) => item.body.expectedRevision), [0, 1, 2, 3, 4]);
  assert.equal(state.legal[0].status, "closed");
});

test("security incident list is minimal and details are lazy", async (t) => {
  const { page, state, login } = await screen(t);
  const incident = incidentEntry({ nextAction: "decide_authority" });
  state.incidents = [incident];
  const details = incidentDetails({
    ...incident,
    title: "Tytuł, którego nie pokazujemy na liście",
    details: "Sekretny opis recipient@example.com",
    assessment: incidentAssessment({ details: "Sekretny opis recipient@example.com", detectedAt: "2026-09-03T07:00:00.000Z", occurredAt: "2026-09-03T06:30:00.000Z", containedAt: "2026-09-03T06:45:00.000Z", specialData: true }),
    authorityReason: "Powód poufny",
    subjectReason: "Inny powód",
    authorityDecision: "required",
    authorityExportVersion: 1,
  });
  state.incidentDetails[incident.incidentId] = details;
  await login();
  const list = page.locator(".admin-security-queue .admin-report-list");
  await expect(list.getByRole("heading", { name: "Do oceny", exact: true })).toBeVisible();
  const listText = await list.innerText();
  assert.match(listText, /Podejmij decyzję dotyczącą UODO/u);
  assert.equal(listText.includes(incident.incidentId), false);
  assert.equal(listText.includes(details.title), false);
  assert.equal(listText.includes("Sekretny opis"), false);
  assert.equal(listText.includes("recipient@example.com"), false);
  assert.equal(state.requests.filter((request) => request.path === `/v1/admin/security-incidents/${incident.incidentId}`).length, 0);
  await list.getByRole("button", { name: "Otwórz szczegóły" }).click();
  const region = page.getByRole("region", { name: "Szczegóły incydentu" });
  await expect(region).toContainText("Sekretny opis recipient@example.com");
  await expect(region).toContainText("Kategorie danych");
  await expect(region).toContainText("Dane szczególnej kategorii");
  await expect(region).toContainText("Opanowano");
  await expect(region).toContainText("Utworzono");
  await region.locator("summary").filter({ hasText: "Historia" }).click();
  await expect(region).toContainText("Utworzono incydent");
  await region.locator("summary").filter({ hasText: "Eksport i ręczny dowód dla UODO" }).click();
  await page.evaluate(() => {
    window.securityExportTest = { created: 0, revoked: [], download: null, mime: null };
    URL.createObjectURL = (blob) => { window.securityExportTest.created += 1; window.securityExportTest.mime = blob.type; return "blob:security-export"; };
    URL.revokeObjectURL = (value) => { window.securityExportTest.revoked.push(value); };
    HTMLAnchorElement.prototype.click = function click() { window.securityExportTest.download = { href: this.href, name: this.download }; };
  });
  await region.getByRole("button", { name: /Pobierz eksport UODO/u }).click();
  await expect(region.getByText("Pobrano dokładny eksport UODO, wersja 1.", { exact: true })).toBeVisible();
  const exportRuntime = await page.evaluate(() => window.securityExportTest);
  assert.equal(exportRuntime.created, 1);
  assert.equal(exportRuntime.mime, "application/json;charset=utf-8");
  assert.deepEqual(exportRuntime.revoked, ["blob:security-export"]);
  assert.match(exportRuntime.download.name, /authority-export-v1\.json/u);
  const download = state.requests.find((request) => request.path === `/v1/admin/security-incidents/${incident.incidentId}/authority-exports/1`);
  assert.ok(download);
  assert.equal(download.token, "Bearer token:admin@example.test");
  assert.equal(download.path.includes("token"), false);
  assert.equal(state.requests.filter((request) => request.path === `/v1/admin/security-incidents/${incident.incidentId}`).length, 1);
  state.handler = async (route) => {
    if (route.request().url().includes("/authority-exports/") && route.request().method() === "GET") {
      await route.fulfill({ json: { payload: "", digest: "d".repeat(42), version: 1, extra: true } });
      return true;
    }
    return false;
  };
  await region.getByRole("button", { name: /Pobierz eksport UODO/u }).click();
  await expect(region.getByRole("status")).toContainText("Serwer nie potwierdził dokładnej wersji eksportu");
  assert.equal((await page.evaluate(() => window.securityExportTest)).created, 1);
});

test("security incident creation sends the complete current assessment contract", async (t) => {
  const { page, state, login } = await screen(t);
  await login();
  const panel = page.locator(".admin-security-queue");
  await panel.locator("summary").filter({ hasText: "Dodaj incydent" }).click();
  await panel.getByLabel("Tytuł roboczy").fill("Nowy incydent");
  const fields = {
    "Opis i ocena": "Pierwsza ocena incydentu.",
    "Wykryto (data i czas)": "2026-09-07T10:00",
    "Opanowano (data i czas, opcjonalnie)": "2026-09-07T12:00",
    "Kategorie danych": "Dane konta",
    "Szacowana liczba osób": "1",
    "Szacowana liczba rekordów": "1",
    "Wpływ na poufność": "Niski",
    "Wpływ na integralność": "Brak",
    "Wpływ na dostępność": "Brak",
    "Możliwe konsekwencje": "Konieczność weryfikacji.",
    "Prawdopodobieństwo": "Niskie",
    "Dotkliwość": "Niska",
    "Działania ograniczające": "Dostęp ograniczony.",
    "Działania naprawcze": "Dane zweryfikowane.",
    "Działania zapobiegawcze": "Dodano monitoring.",
    "Podsumowanie po incydencie": "Przegląd zakończony.",
  };
  for (const [label, value] of Object.entries(fields)) await panel.getByLabel(label, { exact: true }).fill(value);
  await panel.getByRole("button", { name: "Utwórz incydent" }).click();
  await expect(panel.getByText("Incydent zapisano.", { exact: false })).toBeVisible();
  const post = state.requests.find((request) => request.method === "POST" && request.path === "/v1/admin/security-incidents");
  assert.equal(post.body.title, "Nowy incydent");
  assert.equal(post.body.details, fields["Opis i ocena"]);
  assert.match(post.body.detectedAt, /T/u);
  assert.match(post.body.containedAt, /T/u);
  assert.equal(post.body.specialData, false);
  for (const key of ["categories", "dataSubjectCount", "recordCount", "confidentialityImpact", "integrityImpact", "availabilityImpact", "consequences", "likelihood", "severity", "containment", "remediation", "prevention", "postmortem"]) assert.ok(post.body[key]);
  assert.equal(Object.hasOwn(post.body, "occurredAt"), false);
  const listText = await panel.locator(".admin-report-list").innerText();
  assert.equal(listText.includes("Nowy incydent"), false);
  assert.equal(listText.includes(fields["Opis i ocena"]), false);
  await expect(panel.getByLabel("Tytuł roboczy")).toHaveValue("");
  await expect(panel.getByLabel("Opis i ocena")).toHaveValue("");
  assert.equal(Object.hasOwn(post.body, "clientRequestId"), false);
});

test("uncertain security incident creation stays blocked after refresh", async (t) => {
  const { page, state, login } = await screen(t);
  await login();
  const panel = page.locator(".admin-security-queue");
  await panel.locator("summary").filter({ hasText: "Dodaj incydent" }).click();
  await panel.getByLabel("Tytuł roboczy").fill("Niepewny zapis");
  const fields = {
    "Opis i ocena": "Ocena zapisu oczekującego na potwierdzenie.",
    "Wykryto (data i czas)": "2026-09-07T10:00",
    "Kategorie danych": "Dane konta",
    "Szacowana liczba osób": "1",
    "Szacowana liczba rekordów": "1",
    "Wpływ na poufność": "Niski",
    "Wpływ na integralność": "Brak",
    "Wpływ na dostępność": "Brak",
    "Możliwe konsekwencje": "Weryfikacja.",
    "Prawdopodobieństwo": "Niskie",
    "Dotkliwość": "Niska",
    "Działania ograniczające": "Dostęp ograniczony.",
    "Działania naprawcze": "Dane zweryfikowane.",
    "Działania zapobiegawcze": "Monitoring.",
    "Podsumowanie po incydencie": "Przegląd.",
  };
  for (const [label, value] of Object.entries(fields)) await panel.getByLabel(label, { exact: true }).fill(value);
  state.handler = async (route) => {
    if (route.request().url().endsWith("/v1/admin/security-incidents") && route.request().method() === "POST") {
      await route.fulfill({ status: 503, json: { error: { code: "security_incident_email_unavailable" } } });
      return true;
    }
    return false;
  };
  const createButton = panel.getByRole("button", { name: "Utwórz incydent" });
  await createButton.click();
  await expect(panel.getByRole("alert")).toContainText(/wynik utworzenia jest niepewny/iu);
  await expect(createButton).toBeDisabled();
  assert.equal(state.requests.filter((request) => request.method === "POST" && request.path === "/v1/admin/security-incidents").length, 1);
  state.handler = null;
  await panel.getByRole("button", { name: "Odśwież incydenty" }).click();
  await expect(createButton).toBeDisabled();
});

test("security incident writes send expectedRevision and a 409 locks until refresh", async (t) => {
  const { page, state, login } = await screen(t);
  const incident = incidentEntry();
  state.incidents = [incident];
  state.incidentDetails[incident.incidentId] = incidentDetails(incident);
  await login();
  const panel = page.locator(".admin-security-queue");
  await panel.getByRole("button", { name: "Otwórz szczegóły" }).click();
  await panel.getByRole("button", { name: "Potwierdź świadomość 72 godzin" }).click();
  await expect(panel.getByRole("button", { name: "Świadomość potwierdzona" })).toBeDisabled();
  const awareness = state.requests.filter((request) => request.method === "PATCH" && request.path.includes("security-incidents")).at(-1);
  assert.equal(awareness.body.expectedRevision, 0);
  state.handler = async (route) => { if (route.request().url().includes("/v1/admin/security-incidents/") && route.request().method() === "PATCH") { await route.fulfill({ status: 409, json: { error: { code: "security_incident_revision_conflict" } } }); return true; } return false; };
  const classification = panel.locator("form").filter({ hasText: "Klasyfikacja" }).first();
  await classification.getByRole("combobox").selectOption("breach_confirmed");
  await classification.getByRole("textbox").fill("Ocena po potwierdzeniu świadomości");
  await classification.getByRole("button", { name: "Zapisz klasyfikację" }).click();
  await expect(panel.getByRole("alert")).toContainText("Odśwież listę");
  await expect(classification.getByRole("button", { name: "Zapisz klasyfikację" })).toBeDisabled();
  state.handler = null;
  await panel.getByRole("button", { name: "Odśwież incydenty" }).click();
  await expect(panel.getByRole("heading", { name: "Do oceny", exact: true })).toBeVisible();
  await panel.getByRole("button", { name: "Otwórz szczegóły" }).click();
  await expect(panel.locator("form").filter({ hasText: "Klasyfikacja" }).first().getByRole("button", { name: "Zapisz klasyfikację" })).toBeEnabled();
});

test("security incident copy explains manual UODO handling and a 503 write stays uncertain", async (t) => {
  const { page, state, login } = await screen(t);
  const incident = incidentEntry({ classification: "breach_confirmed", awarenessAt: "2026-09-07T08:00:00Z", authorityDeadlineAt: "2026-09-10T08:00:00Z", authorityDecision: "not_required", subjectDecision: "required", subjectNotificationStatus: "prepared" });
  state.incidents = [incident];
  state.incidentDetails[incident.incidentId] = incidentDetails({ ...incident, preparedRecipients: [{ recipientPseudonym: "recipient-0000000000000000", snapshotVersion: 1 }], subjectNotifications: [{ recipientPseudonym: "recipient-1111111111111111", snapshotVersion: 0 + 1, status: "superseded", deliveryId: "33333333-3333-4333-8333-333333333333" }] });
  await login();
  const panel = page.locator(".admin-security-queue");
  await panel.getByRole("button", { name: "Otwórz szczegóły" }).click();
  await panel.locator("summary").filter({ hasText: "Eksport i ręczny dowód dla UODO" }).click();
  await expect(panel.getByText("System nie wysyła zgłoszeń do UODO. Zapisuje wyłącznie ręczny dowód.", { exact: true })).toBeVisible();
  await panel.locator("summary").filter({ hasText: "Zawiadomienie osób" }).click();
  await expect(panel.getByText("Te próby dotyczą wcześniejszej wersji zawiadomienia i są nieaktywne.", { exact: true })).toBeVisible();
  state.handler = async (route) => { if (route.request().url().includes("/v1/admin/security-incidents/") && route.request().method() === "PATCH") { await route.fulfill({ status: 503, json: { error: { code: "security_incident_email_unavailable" } } }); return true; } return false; };
  await panel.getByRole("button", { name: "Wyślij zawiadomienie — adresat 1" }).click();
  await expect(panel.getByRole("alert")).toContainText("Wynik doręczenia jest niepewny");
  await expect(panel.getByRole("alert")).not.toContainText("SMTP");
  await expect(panel.getByRole("button", { name: "Wyślij zawiadomienie — adresat 1" })).toBeDisabled();
  state.handler = null;
  await panel.getByRole("button", { name: "Odśwież incydenty" }).click();
  await panel.getByRole("button", { name: "Otwórz szczegóły" }).click();
  await panel.locator("summary").filter({ hasText: "Zawiadomienie osób" }).click();
  await expect(panel.getByRole("button", { name: "Wyślij zawiadomienie — adresat 1" })).toBeDisabled();
});

test("late incident details cannot restore sensitive UI after logout", async (t) => {
  const { page, state, login } = await screen(t);
  const incident = incidentEntry();
  state.incidents = [incident];
  state.incidentDetails[incident.incidentId] = incidentDetails({ ...incident, details: "Nie powinno wrócić po wylogowaniu" });
  await login();
  let finish;
  state.handler = async (route) => { if (route.request().url().includes(`/v1/admin/security-incidents/${incident.incidentId}`) && route.request().method() === "GET") { await new Promise((resolve) => { finish = resolve; }); await route.fulfill({ json: { incident: state.incidentDetails[incident.incidentId] } }).catch(() => {}); return true; } return false; };
  await page.locator(".admin-security-queue").getByRole("button", { name: "Otwórz szczegóły" }).click();
  await expect.poll(() => Boolean(finish)).toBe(true);
  state.handler = null;
  await page.getByRole("button", { name: "Wyloguj się" }).click();
  await expect(page.getByLabel("Adres e-mail")).toBeVisible();
  finish();
  await page.evaluate(() => new Promise(requestAnimationFrame));
  await expect(page.locator(".security-incident-detail")).toHaveCount(0);
});

test("delayed logout prevents another authentication operation", async (t) => {
  const { page, login, ready } = await screen(t);
  await login(); await ready();
  await page.evaluate(() => { adminTestAuth.logoutMode = "pending"; });
  await page.getByRole("button", { name: "Wyloguj się" }).click();
  await expect(page.getByLabel("Adres e-mail")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Wyloguj się" })).toBeDisabled();
  await expect(page.locator(".admin-report")).toHaveCount(0);
  await page.evaluate(() => adminTestAuth.logout.resolve());
  await expect(page.getByRole("button", { name: "Zaloguj się", exact: true })).toBeEnabled();
});

for (const mode of ["failure", "cleared-failure"]) {
  test(`failed logout (${mode}) is explicit and retryable`, async (t) => {
    const { page, login, ready } = await screen(t);
    await login(); await ready();
    await page.evaluate((value) => { adminTestAuth.logoutMode = value; }, mode);
    await page.getByRole("button", { name: "Wyloguj się" }).click();
    await expect(page.getByText(/Nie udało się wylogować/)).toBeVisible();
    await expect(page.getByLabel("Hasło")).toHaveCount(0);
    await expect(page.locator(".admin-report")).toHaveCount(0);
    await page.evaluate(() => { adminTestAuth.logoutMode = "success"; });
    await page.getByRole("button", { name: "Ponów wylogowanie" }).click();
    await expect(page.getByLabel("Hasło")).toHaveValue("");
  });
}

for (const status of [401, 403]) {
  test(`GET ${status} removes previously visible data`, async (t) => {
    const { page, state, login, ready } = await screen(t);
    await login(); await ready();
    state.handler = async (route) => { await route.fulfill({ status, json: {} }); return true; };
    await page.getByRole("button", { name: "Odśwież kolejkę" }).click();
    await expect(page.getByRole("alert")).toContainText("Dostęp administratora");
    await expect(page.locator(".admin-report")).toHaveCount(0);
  });
}

for (const status of [404, 409]) {
  test(`PATCH ${status} requires successful refresh before another write`, async (t) => {
    const { page, state, login, ready } = await screen(t);
    await login(); await ready();
    state.handler = async (route) => { await route.fulfill({ status, json: {} }); return true; };
    await page.getByRole("button", { name: "Rozpocznij analizę" }).click();
    await expect(page.getByRole("alert")).toContainText("Odśwież kolejkę");
    await expect(page.getByRole("button", { name: "Rozpocznij analizę" })).toBeDisabled();
    state.handler = null;
    await page.getByRole("button", { name: "Odśwież kolejkę" }).click();
    await ready();
  });
}

test("uncertain PATCH and failed refresh keep writes locked until a successful read", async (t) => {
  const { page, state, login, ready } = await screen(t);
  await login(); await ready();
  state.handler = async (route) => { await route.abort("failed"); return true; };
  await page.getByRole("button", { name: "Rozpocznij analizę" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await page.getByRole("button", { name: "Odśwież kolejkę" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.getByRole("button", { name: "Rozpocznij analizę" })).toBeDisabled();
  state.handler = null;
  await page.getByRole("button", { name: "Odśwież kolejkę" }).click();
  await ready();
  assert.equal(state.requests.filter((r) => r.method === "PATCH").length, 1);
});

test("manual refresh asks Firebase for refreshed claims", async (t) => {
  const { page, login, ready } = await screen(t);
  await login(); await ready();
  assert.equal(await page.evaluate(() => adminTestAuth.tokenRequests[0].force), false);
  await page.getByRole("button", { name: "Odśwież kolejkę" }).click();
  await ready();
  assert.equal(await page.evaluate(() => adminTestAuth.tokenRequests.at(-1).force), true);
});

test("token timeout locks writes and a late token cannot issue a stale request", async (t) => {
  const { page, state, login, ready } = await screen(t);
  await login(); await ready();
  await page.clock.install();
  await page.evaluate(() => { adminTestAuth.tokenMode = "pending"; });
  const requestsBeforeRefresh = state.requests.length;
  await page.getByRole("button", { name: "Odśwież kolejkę" }).click();
  await page.clock.runFor(12001);
  await expect(page.getByRole("alert")).toContainText("Przekroczono czas");
  await expect(page.getByRole("button", { name: "Rozpocznij analizę" })).toBeDisabled();
  await page.evaluate(() => { adminTestAuth.tokens.forEach((finish) => finish()); adminTestAuth.tokenMode = "success"; });
  assert.equal(state.requests.length, requestsBeforeRefresh);
  await page.getByRole("button", { name: "Odśwież kolejkę" }).click();
  await ready();
});

test("duplicate sign-in and duplicate PATCH produce one operation each", async (t) => {
  const { page, state, login, ready } = await screen(t);
  await page.evaluate(() => { adminTestAuth.loginMode = "pending"; });
  await login();
  await page.locator("form").evaluate((form) => form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
  assert.equal(await page.evaluate(() => adminTestAuth.loginCalls), 1);
  await page.evaluate(() => adminTestAuth.login.resolve());
  await ready();
  await page.getByRole("button", { name: "Rozpocznij analizę" }).evaluate((button) => { button.click(); button.click(); });
  await expect(page.getByRole("button", { name: "Oznacz jako rozwiązane" })).toBeEnabled();
  assert.equal(state.requests.filter((r) => r.method === "PATCH").length, 1);
});

for (const changedSession of [false, true]) {
  test(`late GET cannot restore data after ${changedSession ? "user change" : "logout"}`, async (t) => {
    const { page, state, login, ready } = await screen(t);
    await login(); await ready();
    let finish;
    state.handler = async (route) => {
      await new Promise((resolve) => { finish = resolve; });
      await route.fulfill({ json: { reports: [entry("resolved")] } }).catch(() => {});
      return true;
    };
    await page.getByRole("button", { name: "Odśwież kolejkę" }).click();
    await expect.poll(() => Boolean(finish)).toBe(true);
    state.handler = null;
    if (changedSession) {
      state.reports = [];
      await page.evaluate(() => adminTestAuth.emit("second@example.test"));
      await page.getByRole("button", { name: /^Zgłoszenia/ }).click();
    await expect(page.getByText("Kolejka jest pusta.")).toBeVisible();
    } else {
      await page.getByRole("button", { name: "Wyloguj się" }).click();
      await expect(page.getByLabel("Hasło")).toBeVisible();
    }
    finish();
    await expect(page.locator(".admin-report")).toHaveCount(0);
  });
}

test("timeout covers a response body that never completes", async (t) => {
  const { page, login, ready } = await screen(t);
  await login(); await ready();
  await page.clock.install();
  await page.evaluate(() => {
    const original = window.fetch;
    window.fetch = (url, options) => options?.method === "PATCH"
      ? Promise.resolve(new Response(new ReadableStream({ start(controller) {
        controller.enqueue(new TextEncoder().encode('{"report":'));
      } }), { headers: { "content-type": "application/json" } }))
      : original(url, options);
  });
  await page.getByRole("button", { name: "Rozpocznij analizę" }).click();
  await page.clock.runFor(12001);
  await expect(page.getByRole("alert")).toContainText("Wynik zapisu jest niepewny");
  await expect(page.getByRole("button", { name: "Rozpocznij analizę" })).toBeDisabled();
  await page.getByRole("button", { name: "Odśwież kolejkę" }).click();
  await ready();
});

for (const method of ["GET", "PATCH"]) {
  test(`late ${method} success ignoring abort cannot alter a different session`, async (t) => {
    const { page, state, login, ready } = await screen(t);
    await login(); await ready();
    await page.evaluate((heldMethod) => {
      const original = window.fetch;
      window.fetch = (url, options) => (options?.method || "GET") === heldMethod
        ? new Promise((resolve) => {
          window.finishAdminRequest = (payload) => resolve(new Response(JSON.stringify(payload)));
          window.restoreAdminFetch = () => { window.fetch = original; };
        }) : original(url, options);
    }, method);
    await page.getByRole("button", { name: method === "GET" ? "Odśwież kolejkę" : "Rozpocznij analizę" }).click();
    await expect.poll(() => page.evaluate(() => Boolean(window.finishAdminRequest))).toBe(true);
    state.reports = [];
    await page.evaluate(() => { window.restoreAdminFetch(); adminTestAuth.emit("second@example.test"); });
    await page.getByRole("button", { name: /^Zgłoszenia/ }).click();
    await expect(page.getByText("Kolejka jest pusta.")).toBeVisible();
    await page.evaluate(({ heldMethod, report }) => {
      window.finishAdminRequest(heldMethod === "GET" ? { reports: [report] } : { report });
    }, { heldMethod: method, report: entry("in_review") });
    await page.evaluate(() => new Promise(requestAnimationFrame));
    await expect(page.locator(".admin-report")).toHaveCount(0);
    await page.getByRole("button", { name: /^Zgłoszenia/ }).click();
    await expect(page.getByText("Kolejka jest pusta.")).toBeVisible();
  });
}

for (const kind of ["login", "logout"]) {
  test(`late ${kind} error cannot overwrite a newer auth session`, async (t) => {
    const { page, state, login, ready } = await screen(t);
    if (kind === "logout") { await login(); await ready(); }
    await page.evaluate((value) => { adminTestAuth[`${value}Mode`] = "pending"; }, kind);
    if (kind === "login") await login();
    else await page.getByRole("button", { name: "Wyloguj się" }).click();
    await expect.poll(() => page.evaluate((value) => Boolean(adminTestAuth[value]), kind)).toBe(true);
    state.reports = [];
    await page.evaluate(() => adminTestAuth.emit("second@example.test"));
    await page.evaluate((value) => adminTestAuth[value].reject(new Error("late auth rejection")), kind);
    await page.getByRole("button", { name: /^Zgłoszenia/ }).click();
    await expect(page.getByText("Kolejka jest pusta.")).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Wyloguj się" })).toBeEnabled();
  });
}

test("malformed queue and mismatched PATCH confirmation never unlock stale data", async (t) => {
  const { page, state, login, ready } = await screen(t);
  await login(); await ready();
  state.handler = async (route) => { await route.fulfill({ json: { report: entry("resolved", "wrong-report") } }); return true; };
  await page.getByRole("button", { name: "Rozpocznij analizę" }).click();
  await expect(page.getByRole("alert")).toContainText("Serwer nie potwierdził");
  state.handler = async (route) => { await route.fulfill({ json: { reports: [null] } }); return true; };
  await page.getByRole("button", { name: "Odśwież kolejkę" }).click();
  await expect(page.getByRole("alert")).toContainText("Nie udało się odczytać");
  await expect(page.getByRole("button", { name: "Rozpocznij analizę" })).toBeDisabled();
});

test("GET and PATCH are serialized, so an older read cannot roll back a write", async (t) => {
  const { page, state, login, ready } = await screen(t);
  await login(); await ready();
  let finish;
  state.handler = async (route) => {
    await new Promise((resolve) => { finish = resolve; });
    await route.fulfill({ json: { reports: state.reports } });
    return true;
  };
  await page.getByRole("button", { name: "Odśwież kolejkę" }).click();
  await expect.poll(() => Boolean(finish)).toBe(true);
  await expect(page.getByRole("button", { name: "Rozpocznij analizę" })).toBeDisabled();
  assert.equal(state.requests.filter((r) => r.method === "PATCH").length, 0);
  state.handler = null;
  finish();
  await ready();
  await page.getByRole("button", { name: "Rozpocznij analizę" }).click();
  await expect(page.getByRole("button", { name: "Oznacz jako rozwiązane" })).toBeEnabled();
});

test("auth events after a settled logout failure restore the current session UI", async (t) => {
  const { page, login, ready } = await screen(t);
  await login(); await ready();
  await page.evaluate(() => { adminTestAuth.logoutMode = "failure"; });
  await page.getByRole("button", { name: "Wyloguj się" }).click();
  await expect(page.getByRole("button", { name: "Ponów wylogowanie" })).toBeEnabled();
  await page.evaluate(() => adminTestAuth.emit(null));
  await expect(page.getByRole("button", { name: "Zaloguj się", exact: true })).toBeEnabled();
  await page.evaluate(() => adminTestAuth.emit("second@example.test"));
  await ready();
  await expect(page.getByRole("button", { name: "Ponów wylogowanie" })).toHaveCount(0);
});


test("administrator can inspect statistics, question content, search and usage", async (t) => {
  const { page, login } = await screen(t);
  await login();
  await expect(page.getByRole("heading", { name: "Przegląd", exact: true })).toBeVisible();
  await expect(page.getByText("Pytania w bazie", { exact: true })).toBeVisible();
  if (process.env.ADMIN_SCREENSHOT_DIR) await page.screenshot({ path: resolve(process.env.ADMIN_SCREENSHOT_DIR, "admin-overview.png"), fullPage: true });
  await page.getByRole("button", { name: "Test Track", exact: true }).click();
  await expect(page.getByLabel("Ścieżka", { exact: true })).toHaveValue("test-track");
  await page.locator(".admin-question > summary").click();
  await expect(page.getByText("Equal elements retain their order.", { exact: true })).toBeVisible();
  await expect(page.locator('[data-correct="true"]')).toContainText("Stable sort");
  if (process.env.ADMIN_SCREENSHOT_DIR) await page.screenshot({ path: resolve(process.env.ADMIN_SCREENSHOT_DIR, "admin-questions.png"), fullPage: true });
  await page.getByLabel("Szukaj pytania").fill("missing");
  await page.getByRole("button", { name: "Szukaj", exact: true }).click();
  await expect(page.getByText("Brak pytań spełniających kryteria.", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Użycie aplikacji", exact: true }).click();
  await expect(page.getByText("Konta użytkowników", { exact: true })).toBeVisible();
  await expect(page.getByText("Nie obejmują nauki wyłącznie offline", { exact: false })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  if (process.env.ADMIN_SCREENSHOT_DIR) await page.screenshot({ path: resolve(process.env.ADMIN_SCREENSHOT_DIR, "admin-mobile.png"), fullPage: true });
});

test("question inspection renders canonical interaction shapes and authored wrong-answer feedback", async (t) => {
  const { page, login } = await screen(t);
  await login();
  await page.getByRole("button", { name: "Baza pytań", exact: true }).click();
  await page.getByLabel("Szukaj pytania").fill("rich");
  await page.getByRole("button", { name: "Szukaj", exact: true }).click();
  await expect(page.locator('.admin-question[data-interaction-type="choice"] > summary')).toHaveCount(1);
  await expect(page.locator('.admin-question[data-interaction-type="ordering"] > summary')).toHaveCount(3);
  await expect(page.locator('.admin-question[data-interaction-type="complexity"] > summary')).toHaveCount(1);
  await expect(page.locator('.admin-question[data-interaction-type="decision_matrix"] > summary')).toHaveCount(1);

  const choice = page.locator('.admin-question[data-interaction-type="choice"]');
  await choice.locator("summary").first().click();
  await expect(choice.locator('[data-answer-id="stable"][data-correct="true"]')).toContainText("Poprawna odpowiedź");
  await expect(choice.locator('[data-feedback-type="wrong-option"]')).toHaveCount(2);
  await expect(choice.locator('[data-feedback-type="wrong-option"]').nth(0)).toContainText("Sorting changes");
  await expect(choice.locator('[data-feedback-type="wrong-option"]').nth(1)).toContainText("every occurrence");

  const orderingById = page.locator('.admin-question[data-interaction-type="ordering"]').nth(0);
  await orderingById.locator("summary").first().click();
  assert.deepEqual(await orderingById.locator(".admin-ordering-list .admin-answer-text").allTextContents(), [
    "State the required contract.", "Construct a counterexample.", "Compare the result with the postcondition.",
  ]);
  await expect(orderingById.locator('[data-feedback-type="wrong-element"]')).toHaveCount(3);
  await expect(orderingById.locator('[data-feedback-type="broken-relation"]')).toContainText("Testing before stating");

  const orderingByElementId = page.locator('.admin-question[data-interaction-type="ordering"]').nth(1);
  await orderingByElementId.locator("summary").first().click();
  await expect(orderingByElementId.locator('[data-element-id="measure"]')).toContainText("Measure the current contract");
  await expect(orderingByElementId.locator('[data-feedback-type="wrong-element"]')).toContainText("Retiring before migration");

  const orderingWithoutCanonicalOrder = page.locator('.admin-question[data-interaction-type="ordering"]').nth(2);
  await orderingWithoutCanonicalOrder.locator("summary").first().click();
  await expect(orderingWithoutCanonicalOrder.locator("h3").first()).toHaveText("Zadeklarowane elementy");
  await expect(orderingWithoutCanonicalOrder.locator('[data-correct="unknown"]')).toHaveCount(2);
  await expect(orderingWithoutCanonicalOrder.locator('[data-feedback-type="wrong-element"]')).toContainText("Staging without evidence");

  const complexity = page.locator('.admin-question[data-interaction-type="complexity"]');
  await complexity.locator("summary").first().click();
  await expect(complexity.getByRole("rowheader", { name: "Czas", exact: true })).toBeVisible();
  await expect(complexity.locator('tr[data-dimension-id="time"] td:nth-child(2) li[data-value-id="O(n)"][data-correct="true"]')).toHaveCount(1);
  await expect(complexity.getByText("Aliasy normalizacji", { exact: true })).toBeVisible();

  const matrix = page.locator('.admin-question[data-interaction-type="decision_matrix"]');
  await matrix.locator("summary").first().click();
  await expect(matrix.locator('tr[data-dimension-id="semantics"][data-value-id="native"][data-correct="true"]')).toContainText("Poprawna wartość");
  await expect(matrix.locator('[data-feedback-type="wrong-value"]').first()).toContainText("Visual styling");
  await expect(matrix.locator('[data-feedback-type="omitted-value"]')).toContainText("accessible name");
  await expect(matrix.locator("[data-json-diagnostic='true']")).toHaveCount(1);

  const questionPanel = page.locator(".admin-panel");
  await page.evaluate(() => document.activeElement?.blur());
  await page.addStyleTag({ content: ".skip-link, .site-header { visibility: hidden !important; }" });
  if (process.env.ADMIN_SCREENSHOT_DIR) await questionPanel.screenshot({ path: resolve(process.env.ADMIN_SCREENSHOT_DIR, "admin-rich-desktop.png") });
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  const complexityTableRegion = complexity.getByRole("region", { name: "Tabela złożoności obliczeniowej" });
  await complexityTableRegion.focus();
  assert.equal(await complexityTableRegion.evaluate((element) => document.activeElement === element), true);
  await page.evaluate(() => document.activeElement?.blur());
  if (process.env.ADMIN_SCREENSHOT_DIR) await questionPanel.screenshot({ path: resolve(process.env.ADMIN_SCREENSHOT_DIR, "admin-rich-mobile.png") });
});

test("overview clears previously loaded statistics when access is revoked", async (t) => {
  const { page, login } = await screen(t);
  await login();
  await expect(page.getByRole("button", { name: "Test Track", exact: true })).toBeVisible();
  await page.route(`${api}/v1/admin/overview`, (route) => route.fulfill({ status: 403, json: {} }));
  await page.getByRole("button", { name: "Odśwież dane", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Brak dostępu administratora");
  await expect(page.locator(".admin-metric")).toHaveCount(0);
});

test("question read failure is explicit and retry restores results", async (t) => {
  const { page, login } = await screen(t);
  await login();
  await page.route(`${api}/v1/admin/questions?**`, (route) => route.fulfill({ status: 503, json: { error: { code: "question_inspection_unavailable" } } }));
  await page.getByRole("button", { name: "Baza pytań", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Baza pytań nie jest podłączona");
  await page.unroute(`${api}/v1/admin/questions?**`);
  await page.getByRole("button", { name: "Odśwież dane", exact: true }).click();
  await expect(page.locator(".admin-question > summary")).toContainText("Which choice preserves ordering?");
});

async function notificationFixture(t) {
  const context = await browser.newContext();
  t.after(() => context.close());
  const page = await context.newPage();
  await page.route("**/*", (route) => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.goto(origin);
  await page.evaluate(async () => {
    window.notificationFixture = await import("/src/components/SecurityIncidentsPanel.jsx");
  });
  return (props, pending = [], legacy = false) => page.evaluate(({ props, pending, legacy }) =>
    window.notificationFixture.renderNotificationFixture(props, pending, legacy), { props, pending, legacy });
}

test("PAT-OPT-004 exact versions, first duplicate and current pending preserve notification controls", async (t) => {
  const render = await notificationFixture(t);
  const recipient = (name, snapshotVersion = 1) => ({ recipientPseudonym: `recipient-${name}`, snapshotVersion });
  const prepared = [recipient("same", 1), recipient("same", 2), recipient("duplicate"), recipient("wildcard"), recipient("available"), recipient("unknown"), recipient("history"), recipient("other-version")];
  const notification = (recipient, status, id) => ({ ...recipient, status, deliveryId: `delivery-${id}` });
  const selected = incidentDetails({ subjectNotificationStatus: "prepared", preparedRecipients: prepared, subjectNotifications: [
    notification(prepared[0], "sent", 1), notification(prepared[1], "failed", 2),
    notification(prepared[2], "pending", 3), notification(prepared[2], "sent", 4),
    notification(prepared[5], "unknown", 5), notification(prepared[6], "superseded", 6),
    notification(recipient("other-version", 2), "sent", 7),
    notification(recipient("unprepared"), "unknown", 8),
  ] });
  const operation = (recipient, domain = "security-incidents", resource = `security:${selected.incidentId}`) => ({ domain, resource, effect: `subject-notification:${recipient.recipientPseudonym}:${recipient.snapshotVersion}` });
  const pending = [operation(prepared[3], "security-incidents", "*"), operation(prepared[4], "other-domain"), operation(prepared[4], "security-incidents", "security:other"), operation(recipient("other-version", 2))];
  const props = { selected, busy: false, disabled: false, mutationLocked: false, recoveryLocked: false };
  const legacy = await render(props, pending, true);
  const current = await render(props, pending);
  const controls = ({ counts, ...snapshot }) => snapshot;
  assert.deepEqual(controls(current), controls(legacy));
  assert.deepEqual(current.buttons.map(({ disabled }) => disabled), [true, true, true, true, false, true, true, false]);
  assert.match(current.buttons[0].text, /Wysłane/u);
  assert.match(current.buttons[1].text, /Wysyłka nieudana/u);
  assert.match(current.buttons[2].text, /W trakcie wysyłki/u);
  assert.equal(current.recoveryForms, 2);
  assert.match(current.history, /wersja 1/u);
  for (const flag of ["busy", "disabled", "mutationLocked"]) {
    const locked = await render({ ...props, [flag]: true }, pending);
    assert.equal(locked.buttons.every(({ disabled }) => disabled), true, flag);
  }
  // Same mounted form: changed detail data must replace the prior index.
  const changed = { ...props, selected: { ...selected, subjectNotifications: [] } };
  const fresh = await render(changed, []);
  assert.equal(fresh.buttons.every(({ disabled }) => !disabled), true);
  const blocked = await render(changed, [operation(prepared[4])]);
  assert.equal(blocked.buttons[4].disabled, true);
  const otherIncident = await render({ ...changed, selected: { ...changed.selected, incidentId: "si_other" } }, null);
  assert.equal(otherIncident.buttons[4].disabled, false);
  const wildcard = await render(changed, [operation(prepared[4], "security-incidents", "*")]);
  assert.equal(wildcard.buttons[4].disabled, true);
  const cleared = await render(changed, []);
  assert.equal(cleared.buttons[4].disabled, false);
});

for (const size of [100, 500]) test(`PAT-OPT-004 ${size} recipients preserve DOM controls with one index and pending read`, async (t) => {
  const render = await notificationFixture(t);
  const prepared = Array.from({ length: size }, (_, index) => ({ recipientPseudonym: `recipient-${String(index).padStart(16, "0")}`, snapshotVersion: index % 2 + 1 }));
  const statuses = ["pending", "sent", "failed", "unknown", "superseded"];
  const selected = incidentDetails({ subjectNotificationStatus: "prepared", preparedRecipients: prepared,
    subjectNotifications: prepared.map((recipient, index) => ({ ...recipient, status: statuses[index % statuses.length], deliveryId: `delivery-${index}` })).reverse(),
  });
  const pending = prepared.map((recipient) => ({ domain: "security-incidents", resource: `security:${selected.incidentId}`, effect: `subject-notification:${recipient.recipientPseudonym}:${recipient.snapshotVersion}` })).reverse();
  const props = { selected, busy: false, disabled: false, mutationLocked: false, recoveryLocked: false };
  const legacy = await render(props, pending, true);
  const current = await render(props, pending);
  const { counts: legacyCounts, ...legacyControls } = legacy;
  const { counts: currentCounts, ...currentControls } = current;
  assert.deepEqual(currentControls, legacyControls);
  assert.equal(current.buttons.length, size);
  assert.equal(current.buttons.every(({ disabled }) => disabled), true);
  assert.deepEqual(legacyCounts, { notificationFindInspections: size * (size + 1) / 2, notificationIndexEntries: 0, pendingReads: size, pendingEffectInspections: size * (size + 1) / 2 });
  assert.deepEqual(currentCounts, { notificationFindInspections: 0, notificationIndexEntries: size, pendingReads: 1, pendingEffectInspections: size });
  t.diagnostic(JSON.stringify({ recipients: size, deliveries: size, pending: size, legacy: legacyCounts, current: currentCounts, measurement: "lookup operations only; no React/DOM time claim" }));
});

test("CH-05 capability probe: mounted localhost page supports SHA-256 WebCrypto", async (t) => {
  const { page, login } = await screen(t);
  await login();
  const digest = await page.evaluate(async () => {
    if (!globalThis.crypto?.subtle) return null;
    const bytes = new TextEncoder().encode("Patternly CH-05 capability probe");
    const result = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(result), (byte) => byte.toString(16).padStart(2, "0")).join("");
  });
  assert.match(digest || "", /^[a-f0-9]{64}$/u);
});

test("CH-05 transport deadline timer is cleared after a successful mounted request", async (t) => {
  const { page, login, ready } = await screen(t);
  await login(); await ready();
  await page.evaluate(() => {
    const originalSet = window.setTimeout.bind(window);
    const originalClear = window.clearTimeout.bind(window);
    window.ch05DeadlineTimers = { created: [], cleared: [] };
    window.setTimeout = (callback, delay, ...args) => {
      const id = originalSet(callback, delay, ...args);
      if (delay === 12000) window.ch05DeadlineTimers.created.push(id);
      return id;
    };
    window.clearTimeout = (id) => {
      if (window.ch05DeadlineTimers.created.includes(id)) window.ch05DeadlineTimers.cleared.push(id);
      return originalClear(id);
    };
  });
  const panel = page.locator(".admin-privacy-queue");
  await panel.getByRole("button", { name: "Odśwież wnioski" }).click();
  await expect(panel.getByText("Brak wniosków.")).toBeVisible();
  const timers = await page.evaluate(() => window.ch05DeadlineTimers);
  assert.equal(timers.created.length, 1);
  assert.deepEqual(timers.cleared, timers.created);
});

test("CH-05 regression: a read deadline releases the panel after fetch never settles", async (t) => {
  const { page, state, login, ready } = await screen(t);
  await login();
  await ready();
  await page.clock.install();
  await page.evaluate(() => {
    const original = window.fetch;
    let first = true;
    window.ch05FetchCalls = 0;
    window.fetch = (input, options) => {
      const url = typeof input === "string" ? input : input.url;
      if (url.includes("/v1/admin/privacy-requests")) window.ch05FetchCalls += 1;
      if (first && url.includes("/v1/admin/privacy-requests")) {
        first = false;
        window.ch05FetchSignal = options.signal;
        return new Promise(() => {});
      }
      return original(input, options);
    };
  });
  const panel = page.locator(".admin-privacy-queue");
  await expect(panel.getByRole("button", { name: "Odśwież wnioski" })).toBeEnabled();
  const before = state.requests.filter((request) => request.path === "/v1/admin/privacy-requests" && request.method === "GET").length;
  await panel.getByRole("button", { name: "Odśwież wnioski" }).click();
  await expect.poll(() => page.evaluate(() => window.ch05FetchCalls)).toBe(1);
  await page.clock.runFor(12001);
  await expect(panel.getByRole("button", { name: "Odśwież wnioski" })).toBeEnabled();
  assert.equal(await page.evaluate(() => window.ch05FetchSignal?.aborted), true);
  await panel.getByRole("button", { name: "Odśwież wnioski" }).click();
  await expect(panel.getByText("Brak wniosków.")).toBeVisible();
  assert.equal(state.requests.filter((request) => request.path === "/v1/admin/privacy-requests" && request.method === "GET").length, before + 1);
});

test("CH-05 regression: body-read deadline aborts and a successful refresh can follow", async (t) => {
  const { page, state, login, ready } = await screen(t);
  await login();
  await ready();
  await page.clock.install();
  await page.evaluate(() => {
    const original = window.fetch;
    let first = true;
    window.ch05FetchCalls = 0;
    window.fetch = (input, options) => {
      const url = typeof input === "string" ? input : input.url;
      if (url.includes("/v1/admin/privacy-requests")) window.ch05FetchCalls += 1;
      if (first && url.includes("/v1/admin/privacy-requests")) {
        first = false;
        const body = new ReadableStream({ start(controller) {
          controller.enqueue(new TextEncoder().encode('{"requests":'));
          options?.signal?.addEventListener("abort", () => controller.error(new DOMException("Aborted", "AbortError")), { once: true });
        } });
        window.ch05BodySignal = options.signal;
        return Promise.resolve(new Response(body, { headers: { "content-type": "application/json" } }));
      }
      return original(input, options);
    };
  });
  const panel = page.locator(".admin-privacy-queue");
  await expect(panel.getByRole("button", { name: "Odśwież wnioski" })).toBeEnabled();
  const before = state.requests.filter((request) => request.path === "/v1/admin/privacy-requests" && request.method === "GET").length;
  await panel.getByRole("button", { name: "Odśwież wnioski" }).click();
  await expect.poll(() => page.evaluate(() => window.ch05FetchCalls)).toBe(1);
  await page.clock.runFor(12001);
  await expect(panel.getByRole("button", { name: "Odśwież wnioski" })).toBeEnabled();
  assert.equal(await page.evaluate(() => window.ch05BodySignal?.aborted), true);
  await panel.getByRole("button", { name: "Odśwież wnioski" }).click();
  await expect(panel.getByText("Brak wniosków.")).toBeVisible();
  assert.equal(state.requests.filter((request) => request.path === "/v1/admin/privacy-requests" && request.method === "GET").length, before + 1);
});

test("CH-05 regression: a timed-out late token cannot dispatch fetch", async (t) => {
  const { page, state, login, ready } = await screen(t);
  await login();
  await ready();
  await page.clock.install();
  await page.evaluate(() => {
    adminTestAuth.tokenMode = "pending";
    adminTestAuth.tokens.length = 0;
    const original = window.fetch;
    window.ch05LateFetchCalls = 0;
    window.fetch = (input, options) => {
      const url = typeof input === "string" ? input : input.url;
      if (url.includes("/v1/admin/privacy-requests")) window.ch05LateFetchCalls += 1;
      return original(input, options);
    };
  });
  await expect(page.locator(".admin-privacy-queue").getByRole("button", { name: "Odśwież wnioski" })).toBeEnabled();
  const before = state.requests.filter((request) => request.path === "/v1/admin/privacy-requests" && request.method === "GET").length;
  await page.locator(".admin-privacy-queue").getByRole("button", { name: "Odśwież wnioski" }).click();
  await expect.poll(() => page.evaluate(() => adminTestAuth.tokens.length)).toBeGreaterThan(0);
  await page.clock.runFor(12001);
  await page.evaluate(() => {
    adminTestAuth.tokens.splice(0).forEach((finish) => finish());
    adminTestAuth.tokenMode = "success";
  });
  await page.clock.runFor(50);
  assert.equal(await page.evaluate(() => window.ch05LateFetchCalls), 0);
  assert.equal(state.requests.filter((request) => request.path === "/v1/admin/privacy-requests" && request.method === "GET").length, before);
});

test("CH-05 regression: legal answer uncertainty survives a newer in-review read and another admin", async (t) => {
  const { page, state, login, ready } = await screen(t);
  await login();
  await ready();
  const panel = page.locator(".admin-legal-queue");
  state.legal = [legalEntry({ status: "in_review", revision: 4 })];
  await panel.getByRole("button", { name: "Odśwież sprawy" }).click();
  await panel.getByRole("button", { name: "Otwórz sprawę" }).click();
  await expect(panel.getByLabel("Odpowiedź dla klienta")).toBeEnabled();
  const response = "Potwierdzamy przyjęcie zgłoszenia i jego dalszą analizę.";
  await panel.getByLabel("Odpowiedź dla klienta").fill(response);
  state.handler = async (route) => {
    if (route.request().method() !== "PATCH" || !new URL(route.request().url()).pathname.startsWith("/v1/admin/legal-requests/")) return false;
    state.legal = [legalEntry({ status: "in_review", revision: 5 })];
    await route.fulfill({ status: 503, json: { error: { code: "legal_request_delivery_unavailable" } } });
    return true;
  };
  await panel.getByRole("button", { name: "Wyślij odpowiedź" }).click();
  await expect.poll(() => state.requests.filter((request) => request.method === "PATCH" && request.path.startsWith("/v1/admin/legal-requests/")).length).toBe(1);
  await expect(panel.getByRole("button", { name: "Odśwież sprawy" })).toBeEnabled();
  state.handler = null;
  await page.evaluate(() => adminTestAuth.emit("second-admin@example.test"));
  await panel.getByRole("button", { name: "Odśwież sprawy" }).click();
  await panel.getByRole("button", { name: "Otwórz sprawę" }).click();
  await expect(panel.getByLabel("Odpowiedź dla klienta")).toBeDisabled();
  await expect(panel.getByRole("button", { name: "Wyślij odpowiedź" })).toBeDisabled();
  assert.equal(state.requests.filter((request) => request.method === "PATCH" && request.path.startsWith("/v1/admin/legal-requests/")).length, 1);
});

test("CH-05 legal answer digest pause is fenced across rapid clicks and account A-B-A", async (t) => {
  const { page, state, login, ready } = await screen(t);
  await login(); await ready();
  const panel = page.locator(".admin-legal-queue");
  state.legal = [legalEntry({ status: "in_review", revision: 4 })];
  await panel.getByRole("button", { name: "Odśwież sprawy" }).click();
  await panel.getByRole("button", { name: "Otwórz sprawę" }).click();
  await expect(panel.getByLabel("Odpowiedź dla klienta")).toBeEnabled();
  await panel.getByLabel("Odpowiedź dla klienta").fill("Odpowiedź kontrolowana podczas digestu.");
  await page.evaluate(() => {
    const subtle = crypto.subtle;
    const digest = subtle.digest.bind(subtle);
    window.ch05DigestStarted = false; window.ch05DigestCalls = 0;
    Object.defineProperty(subtle, "digest", { configurable: true, value: (algorithm, data) => {
      window.ch05DigestStarted = true;
      window.ch05DigestCalls += 1;
      return new Promise((resolve) => { window.ch05DigestRelease = () => digest(algorithm, data).then(resolve); });
    } });
  });
  const patchCount = () => state.requests.filter((request) => request.method === "PATCH" && request.path.startsWith("/v1/admin/legal-requests/")).length;
  await panel.getByRole("button", { name: "Wyślij odpowiedź" }).evaluate((button) => {
    button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
  await expect.poll(() => page.evaluate(() => window.ch05DigestStarted)).toBe(true);
  assert.equal(await page.evaluate(() => window.ch05DigestCalls), 1);
  assert.equal(patchCount(), 0);
  await page.evaluate(() => adminTestAuth.emit("second-admin@example.test"));
  await expect.poll(() => state.requests.filter((request) => request.method === "GET" && request.path === "/v1/admin/legal-requests").length).toBeGreaterThan(2);
  await page.evaluate(() => adminTestAuth.emit("admin@example.test"));
  await expect.poll(() => state.requests.filter((request) => request.method === "GET" && request.path === "/v1/admin/legal-requests").length).toBeGreaterThan(3);
  await page.evaluate(() => window.ch05DigestRelease());
  await expect(panel.getByRole("button", { name: "Odśwież sprawy" })).toBeEnabled();
  await page.waitForTimeout(50);
  assert.equal(patchCount(), 0);
});

test("CH-05 legal answer readback clears only for the exact normalized response", async (t) => {
  const { page, state, login, ready } = await screen(t);
  await login(); await ready();
  const panel = page.locator(".admin-legal-queue");
  const requestId = "lr_11111111-1111-4111-8111-111111111111";
  const response = "Potwierdzamy przyjęcie zgłoszenia i jego dalszą analizę.";
  state.legal = [legalEntry({ status: "in_review", revision: 4 })];
  await panel.getByRole("button", { name: "Odśwież sprawy" }).click();
  await panel.getByRole("button", { name: "Otwórz sprawę" }).click();
  await expect(panel.getByLabel("Odpowiedź dla klienta")).toBeEnabled();
  await panel.getByLabel("Odpowiedź dla klienta").fill(`  ${response}  `);
  state.handler = async (route) => {
    if (route.request().method() !== "PATCH" || !new URL(route.request().url()).pathname.endsWith(`/${requestId}`)) return false;
    state.legal = [legalEntry({ status: "answered", revision: 6, response: "Inna odpowiedź.", answeredAt: "2026-09-04T08:00:00Z" })];
    await route.abort("failed"); return true;
  };
  await panel.getByRole("button", { name: "Wyślij odpowiedź" }).click();
  await expect(panel.getByRole("button", { name: "Odśwież sprawy" })).toBeEnabled();
  state.handler = null;
  await panel.getByRole("button", { name: "Odśwież sprawy" }).click();
  await panel.getByRole("button", { name: "Otwórz sprawę" }).click();
  await expect(panel.getByRole("button", { name: "Zamknij sprawę" })).toBeDisabled();
  state.legal = [legalEntry({ status: "answered", revision: 6, response, answeredAt: "2026-09-04T08:00:00Z" })];
  await panel.getByRole("button", { name: "Odśwież sprawy" }).click();
  await panel.getByRole("button", { name: "Otwórz sprawę" }).click();
  await expect(panel.getByRole("button", { name: "Zamknij sprawę" })).toBeEnabled();
  assert.equal(state.requests.filter((request) => request.method === "PATCH" && request.path.endsWith(`/${requestId}`)).length, 1);
});

test("CH-05 regression: privacy delivery remains uncertain after a revision-only refresh", async (t) => {
  const { page, state, login, ready } = await screen(t);
  await login();
  await ready();
  const panel = page.locator(".admin-privacy-queue");
  const request = privacyEntry("response_ready", 7);
  request.channel = "public";
  request.outcome = "fulfilled";
  state.privacy = [request];
  await panel.getByRole("button", { name: "Odśwież wnioski" }).click();
  await panel.getByRole("button", { name: "Otwórz szczegóły" }).click();
  state.handler = async (route) => {
    if (route.request().method() !== "PATCH" || !new URL(route.request().url()).pathname.startsWith("/v1/admin/privacy-requests/")) return false;
    state.privacy = [{ ...request, revision: 8, status: "response_ready", deliveredAt: null }];
    await route.abort("failed");
    return true;
  };
  await panel.getByRole("button", { name: "Udostępnij odpowiedź" }).click();
  await expect(panel.getByRole("button", { name: "Odśwież wnioski" })).toBeEnabled();
  state.handler = null;
  await panel.getByRole("button", { name: "Odśwież wnioski" }).click();
  await panel.getByRole("button", { name: "Otwórz szczegóły" }).click();
  await expect(panel.getByRole("button", { name: "Udostępnij odpowiedź" })).toBeDisabled();
  assert.equal(state.requests.filter((request) => request.method === "PATCH" && request.path.startsWith("/v1/admin/privacy-requests/")).length, 1);
});

test("CH-05 regression: an unconfirmed extension notice marked failed cannot be retried", async (t) => {
  const { page, state, login, ready } = await screen(t);
  await login();
  await ready();
  const panel = page.locator(".admin-privacy-queue");
  const request = privacyEntry("in_review", 2);
  request.channel = "public";
  state.privacy = [request];
  await panel.getByRole("button", { name: "Odśwież wnioski" }).click();
  await panel.getByRole("button", { name: "Otwórz szczegóły" }).click();
  await panel.getByLabel("Przedłuż termin — uzasadnienie").fill("Potrzebny jest dodatkowy czas na analizę.");
  state.handler = async (route) => {
    if (route.request().method() !== "PATCH" || !new URL(route.request().url()).pathname.startsWith("/v1/admin/privacy-requests/")) return false;
    state.privacy = [{ ...request, revision: 3, extendedAt: "2026-10-04T08:00:00Z", extensionNoticeStatus: "failed" }];
    await route.abort("failed");
    return true;
  };
  await panel.getByRole("button", { name: "Przedłuż termin", exact: true }).click();
  await expect(panel.getByRole("button", { name: "Odśwież wnioski" })).toBeEnabled();
  state.handler = null;
  await panel.getByRole("button", { name: "Odśwież wnioski" }).click();
  await panel.getByRole("button", { name: "Otwórz szczegóły" }).click();
  await expect(panel.getByRole("button", { name: "Ponów powiadomienie o przedłużeniu" })).toBeDisabled();
  assert.equal(state.requests.filter((request) => request.method === "PATCH" && request.path.startsWith("/v1/admin/privacy-requests/")).length, 1);
});

test("CH-05 regression: a pending security notification disables the matching recipient resend", async (t) => {
  const { page, state, login, ready } = await screen(t);
  await login();
  await ready();
  const panel = page.locator(".admin-security-queue");
  const incident = incidentDetails({
    ...incidentEntry({ subjectDecision: "required", subjectNotificationStatus: "pending", revision: 9, nextAction: "send_subject_notification" }),
    preparedRecipients: [{ recipientPseudonym: "recipient-0000000000000000", snapshotVersion: 1 }],
    subjectNotifications: [{ recipientPseudonym: "recipient-0000000000000000", snapshotVersion: 1, status: "pending", deliveryId: "22222222-2222-4222-8222-222222222222" }],
  });
  state.incidents = [incidentEntry({ ...incident, nextAction: "send_subject_notification" })];
  state.incidentDetails[incident.incidentId] = incident;
  await panel.getByRole("button", { name: "Odśwież incydenty" }).click();
  await panel.getByRole("button", { name: "Otwórz szczegóły" }).click();
  await panel.locator("summary").filter({ hasText: "Zawiadomienie osób" }).click();
  await expect(panel.getByRole("button", { name: /Adresat 1: W trakcie wysyłki/u })).toBeDisabled();
  assert.equal(state.requests.filter((request) => request.method === "PATCH" && request.path.startsWith("/v1/admin/security-incidents/")).length, 0);
});

test("CH-05 pending notification remains blocked until manual reconciliation and resolution", async (t) => {
  const { page, state, login, ready } = await screen(t);
  await login(); await ready();
  const panel = page.locator(".admin-security-queue");
  const recipientPseudonym = "recipient-0000000000000000";
  const deliveryId = "22222222-2222-4222-8222-222222222222";
  const incident = incidentDetails({
    ...incidentEntry({ subjectDecision: "required", subjectNotificationStatus: "prepared", revision: 1, nextAction: "send_subject_notification" }),
    preparedRecipients: [{ recipientPseudonym, snapshotVersion: 1 }], subjectNotifications: [],
  });
  state.incidents = [incidentEntry({ ...incident, nextAction: "send_subject_notification" })];
  state.incidentDetails[incident.incidentId] = incident;
  await panel.getByRole("button", { name: "Odśwież incydenty" }).click();
  await panel.getByRole("button", { name: "Otwórz szczegóły" }).click();
  await panel.locator("summary").filter({ hasText: "Zawiadomienie osób" }).click();
  state.handler = async (route) => {
    if (route.request().method() !== "PATCH" || !new URL(route.request().url()).pathname.endsWith(`/${incident.incidentId}`)) return false;
    const body = route.request().postDataJSON();
    if (body.action === "send_subject_notification") {
      state.incidentDetails[incident.incidentId] = { ...incident, revision: 2, subjectNotificationStatus: "pending", subjectNotifications: [{ recipientPseudonym, snapshotVersion: 1, status: "pending", deliveryId }] };
      await route.abort("failed"); return true;
    }
    if (body.action === "reconcile_subject_notifications") {
      const current = state.incidentDetails[incident.incidentId];
      const updated = { ...current, revision: 3, subjectNotificationStatus: "unknown", subjectNotifications: current.subjectNotifications.map((entry) => ({ ...entry, status: "unknown" })) };
      state.incidentDetails[incident.incidentId] = updated;
      await route.fulfill({ json: { incident: updated } }); return true;
    }
    if (body.action === "resolve_subject_notification_unknown") {
      const current = state.incidentDetails[incident.incidentId];
      const updated = { ...current, revision: 4, subjectNotificationStatus: body.outcome, subjectNotifications: current.subjectNotifications.map((entry) => ({ ...entry, status: body.outcome })) };
      state.incidentDetails[incident.incidentId] = updated;
      await route.fulfill({ json: { incident: updated } }); return true;
    }
    return false;
  };
  await panel.getByRole("button", { name: "Wyślij zawiadomienie — adresat 1" }).click();
  await expect.poll(() => state.requests.filter((request) => request.method === "PATCH" && request.path.endsWith(`/${incident.incidentId}`)).length).toBe(1);
  await expect(panel.getByRole("button", { name: "Odśwież incydenty" })).toBeEnabled();
  state.handler = null;
  await panel.getByRole("button", { name: "Odśwież incydenty" }).click();
  await panel.getByRole("button", { name: "Otwórz szczegóły" }).click();
  await panel.locator("summary").filter({ hasText: "Zawiadomienie osób" }).click();
  await expect(panel.getByRole("button", { name: "Sprawdź statusy doręczeń" })).toBeEnabled();
  await expect(panel.getByRole("button", { name: "Wyślij zawiadomienie — adresat 1" })).not.toBeVisible();
  state.handler = async (route) => {
    if (route.request().method() !== "PATCH" || !new URL(route.request().url()).pathname.endsWith(`/${incident.incidentId}`)) return false;
    const body = route.request().postDataJSON();
    if (body.action === "reconcile_subject_notifications") {
      const current = state.incidentDetails[incident.incidentId];
      const updated = { ...current, revision: 3, subjectNotificationStatus: "unknown", subjectNotifications: current.subjectNotifications.map((entry) => ({ ...entry, status: "unknown" })) };
      state.incidentDetails[incident.incidentId] = updated;
      await route.fulfill({ json: { incident: updated } }); return true;
    }
    return false;
  };
  await panel.getByRole("button", { name: "Sprawdź statusy doręczeń" }).click();
  await expect.poll(() => state.incidentDetails[incident.incidentId]?.subjectNotificationStatus).toBe("unknown");
  const notificationDisclosure = panel.locator(".security-incident-detail details").filter({ hasText: "Zawiadomienie osób" });
  await expect(notificationDisclosure).toContainText("Wynik nieznany — wymaga sprawdzenia");
  if (!(await notificationDisclosure.evaluate((details) => details.open))) await panel.locator("summary").filter({ hasText: "Zawiadomienie osób" }).click();
  const recoveryForm = panel.locator("form").filter({ hasText: "Wyjaśnij nieznany wynik doręczenia" });
  await expect(recoveryForm.getByRole("button", { name: "Zapisz wynik" })).toBeVisible();
  await recoveryForm.getByLabel("Uzasadnienie").fill("Sprawdzono listę wysyłek ręcznie.");
  state.handler = async (route) => {
    if (route.request().method() !== "PATCH" || !new URL(route.request().url()).pathname.endsWith(`/${incident.incidentId}`)) return false;
    const body = route.request().postDataJSON();
    if (body.action !== "resolve_subject_notification_unknown") return false;
    assert.equal(body.deliveryId, deliveryId);
    const current = state.incidentDetails[incident.incidentId];
    const updated = { ...current, revision: 4, subjectNotificationStatus: body.outcome, subjectNotifications: current.subjectNotifications.map((entry) => ({ ...entry, status: body.outcome })) };
    state.incidentDetails[incident.incidentId] = updated;
    await route.fulfill({ json: { incident: updated } }); return true;
  };
  await recoveryForm.getByRole("button", { name: "Zapisz wynik" }).click();
  await expect(panel.getByRole("button", { name: "Zapisz klasyfikację" })).toBeEnabled();
  assert.deepEqual(state.requests.filter((request) => request.method === "PATCH" && request.path.endsWith(`/${incident.incidentId}`)).map((request) => request.body.action), ["send_subject_notification", "reconcile_subject_notifications", "resolve_subject_notification_unknown"]);
});

test("CH-05 export detail close aborts a late body before Blob or download", async (t) => {
  const { page, state, login, ready } = await screen(t);
  await login(); await ready();
  const panel = page.locator(".admin-security-queue");
  const incident = incidentDetails({ ...incidentEntry({ authorityDecision: "required", revision: 2 }), authorityExportVersion: 1 });
  state.incidents = [incidentEntry(incident)]; state.incidentDetails[incident.incidentId] = incident;
  await panel.getByRole("button", { name: "Odśwież incydenty" }).click();
  await panel.getByRole("button", { name: "Otwórz szczegóły" }).click();
  await panel.locator("summary").filter({ hasText: "Eksport i ręczny dowód dla UODO" }).click();
  await page.evaluate(() => {
    const original = window.fetch;
    const createObjectURL = URL.createObjectURL.bind(URL);
    window.ch05DownloadEffects = { blobs: 0, clicks: 0 };
    URL.createObjectURL = (...args) => { window.ch05DownloadEffects.blobs += 1; return createObjectURL(...args); };
    document.addEventListener("click", (event) => { if (event.target?.closest?.("a[download]")) window.ch05DownloadEffects.clicks += 1; }, true);
    window.ch05ExportAborted = false;
    window.fetch = (input, options) => {
      const url = typeof input === "string" ? input : input.url;
      if (!url.includes("/authority-exports/")) return original(input, options);
      window.ch05ExportSignal = options.signal;
      options.signal.addEventListener("abort", () => { window.ch05ExportAborted = true; }, { once: true });
      return Promise.resolve({ ok: true, status: 200, json: () => new Promise((resolve) => {
        window.ch05ExportReleaseBody = () => resolve({ payload: "{\"exact\":true}", digest: "d".repeat(43), version: 1 });
      }) });
    };
  });
  await panel.getByRole("button", { name: "Pobierz eksport UODO (wersja 1)" }).click();
  await expect.poll(() => page.evaluate(() => Boolean(window.ch05ExportSignal))).toBe(true);
  await panel.getByRole("button", { name: "Zamknij szczegóły" }).click();
  await expect.poll(() => page.evaluate(() => window.ch05ExportAborted)).toBe(true);
  assert.equal(await page.evaluate(() => window.ch05ExportSignal.aborted), true);
  await page.evaluate(() => window.ch05ExportReleaseBody());
  await page.waitForTimeout(50);
  assert.deepEqual(await page.evaluate(() => window.ch05DownloadEffects), { blobs: 0, clicks: 0 });
});

test("CH-05 regression: uncertain incident creation stays domain-latched across admins without hiding reads", async (t) => {
  const { page, state, login, ready } = await screen(t);
  await login();
  await ready();
  const panel = page.locator(".admin-security-queue");
  await panel.getByText("Dodaj incydent", { exact: true }).click();
  await panel.getByLabel("Tytuł roboczy").fill("Kontrolowany incydent CH-05");
  const fields = {
    "Opis i ocena": "Kontrolowany opis incydentu.",
    "Wykryto (data i czas)": "2026-09-07T10:00",
    "Kategorie danych": "Dane konta",
    "Szacowana liczba osób": "1",
    "Szacowana liczba rekordów": "1",
    "Wpływ na poufność": "Niski",
    "Wpływ na integralność": "Brak",
    "Wpływ na dostępność": "Brak",
    "Możliwe konsekwencje": "Weryfikacja.",
    "Prawdopodobieństwo": "Niskie",
    "Dotkliwość": "Niska",
    "Działania ograniczające": "Dostęp ograniczony.",
    "Działania naprawcze": "Dane zweryfikowane.",
    "Działania zapobiegawcze": "Monitoring.",
    "Podsumowanie po incydencie": "Przegląd.",
  };
  for (const [label, value] of Object.entries(fields)) await panel.getByLabel(label, { exact: true }).fill(value);
  state.handler = async (route) => {
    if (route.request().method() !== "POST" || new URL(route.request().url()).pathname !== "/v1/admin/security-incidents") return false;
    state.incidents = [incidentEntry(), ...state.incidents];
    await route.abort("failed");
    return true;
  };
  await panel.getByRole("button", { name: "Utwórz incydent" }).click();
  await expect.poll(() => state.requests.filter((request) => request.method === "POST" && request.path === "/v1/admin/security-incidents").length).toBe(1);
  await expect(panel.getByRole("button", { name: "Odśwież incydenty" })).toBeEnabled();
  state.handler = null;
  await panel.getByRole("button", { name: "Odśwież incydenty" }).click();
  await expect(panel.getByRole("button", { name: "Otwórz szczegóły" })).toBeVisible();
  await page.evaluate(() => adminTestAuth.emit("second-admin@example.test"));
  await expect(panel.getByRole("button", { name: "Odśwież incydenty" })).toBeEnabled();
  await panel.getByRole("button", { name: "Odśwież incydenty" }).click();
  const createDetails = panel.locator("details.security-incident-create");
  if (!(await createDetails.evaluate((details) => details.open))) await panel.getByText("Dodaj incydent", { exact: true }).click();
  await panel.getByLabel("Tytuł roboczy").fill("Kontrolowany incydent CH-05");
  await panel.getByLabel("Opis i ocena").fill("Kontrolowany opis incydentu.");
  await expect(panel.getByRole("button", { name: "Utwórz incydent" })).toBeDisabled();
  assert.equal(state.requests.filter((request) => request.method === "POST" && request.path === "/v1/admin/security-incidents").length, 1);
  assert.ok(state.requests.filter((request) => request.method === "GET" && request.path === "/v1/admin/security-incidents").length >= 3);
  const unrelated = incidentDetails({ ...incidentEntry({ incidentId: "si_33333333-3333-4333-8333-333333333333" }), title: "Niezależny incydent" });
  state.incidents = [incidentEntry(unrelated)];
  state.incidentDetails[unrelated.incidentId] = unrelated;
  await panel.getByRole("button", { name: "Odśwież incydenty" }).click();
  await panel.getByRole("button", { name: "Otwórz szczegóły" }).click();
  await panel.getByRole("button", { name: "Potwierdź świadomość 72 godzin" }).click();
  await expect(panel.getByRole("button", { name: "Świadomość potwierdzona" })).toBeDisabled();
  assert.equal(state.requests.filter((request) => request.method === "PATCH" && request.path.endsWith(`/${unrelated.incidentId}`)).length, 1);
});

export { screen, legalEntry, privacyEntry, incidentEntry, incidentDetails, expect };

test("administrator can read question review progress by section and module", async (t) => {
  const { page, login } = await screen(t);
  await login();
  await page.getByRole("button", { name: "Postęp przeglądu", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Postęp przeglądu", exact: true })).toBeVisible();
  const table = page.getByRole("region", { name: "Tabela postępu przeglądu" });
  for (const header of ["Ilość wad", "Ilość wątpliwych", "Niesprawdzonych", "Łączna ilość pytań"]) {
    await expect(table.getByRole("columnheader", { name: header, exact: true })).toBeVisible();
  }
  assert.ok(await table.locator(".admin-progress-section").count() > 0);
  if (process.env.ADMIN_SCREENSHOT_DIR) await page.screenshot({ path: resolve(process.env.ADMIN_SCREENSHOT_DIR, "admin-progress.png"), fullPage: false });
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
});

test("administrator can read the work plan by stage and family and filter it", async (t) => {
  const { page, state, login } = await screen(t);
  await login();
  await page.getByRole("button", { name: "Plan prac", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Plan prac", exact: true })).toBeVisible();
  assert.match(state.planRequests[0], /^Bearer .+/u);
  const table = page.getByRole("region", { name: "Tabela pozycji planu" });
  for (const header of ["ID", "Pozycja", "Status"]) {
    await expect(table.getByRole("columnheader", { name: header, exact: true })).toBeVisible();
  }
  const all = await table.locator("tbody tr:not(.admin-progress-section)").count();
  assert.equal(all, 14);
  await page.getByRole("button", { name: /Program UI \(po przeglądzie/ }).click();
  const filtered = await table.locator("tbody tr:not(.admin-progress-section)").count();
  assert.ok(filtered > 0 && filtered < all);
  await page.getByRole("button", { name: "Wyczyść filtry", exact: true }).click();
  await page.getByLabel("Grupowanie").selectOption("family");
  assert.ok(await table.locator(".admin-progress-section").count() > 3);
  await page.getByLabel("Status", { exact: true }).selectOption("czeka_decyzja");
  assert.ok(await table.locator("tbody tr:not(.admin-progress-section)").count() > 0);
  if (process.env.ADMIN_SCREENSHOT_DIR) await page.screenshot({ path: resolve(process.env.ADMIN_SCREENSHOT_DIR, "admin-plan.png"), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
});

test("work plan shows an empty state when no plan is published and loads it after a retry", async (t) => {
  const { page, state, login } = await screen(t);
  state.plan = null;
  await login();
  await page.getByRole("button", { name: "Plan prac", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Plan nie został jeszcze opublikowany" })).toBeVisible();
  assert.equal(await page.getByRole("region", { name: "Tabela pozycji planu" }).count(), 0);
  state.plan = planFixture();
  await page.getByRole("button", { name: "Odśwież dane", exact: true }).last().click();
  await expect(page.getByRole("region", { name: "Tabela pozycji planu" })).toBeVisible();
});

test("work plan shows a Polish error with retry for server failures and malformed data", async (t) => {
  const { page, state, login } = await screen(t);
  state.plan = "error";
  await login();
  await page.getByRole("button", { name: "Plan prac", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Nie udało się pobrać danych");
  state.plan = { ...planFixture(), items: [{ id: "X", title: "Zły status", family: "UI", stage: "S0", status: "nieznany", blocker: "", depends_on: [], note: "", ref: "" }] };
  await page.getByRole("button", { name: "Spróbuj ponownie", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Otrzymano nieprawidłowe dane");
  state.plan = planFixture();
  await page.getByRole("button", { name: "Spróbuj ponownie", exact: true }).click();
  await expect(page.getByRole("region", { name: "Tabela pozycji planu" })).toBeVisible();
  assert.equal(await page.getByRole("alert").count(), 0);
});
