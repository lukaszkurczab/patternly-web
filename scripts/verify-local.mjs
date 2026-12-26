import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer, preview } from "vite";
import { addSyntheticPublicLegalLocales, createAppProducedPublicLegalTestArtifact } from "./publicLegalTestArtifact.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dist = resolve(root, process.env.PATTERNLY_WEB_TEST_OUT_DIR ?? "dist");
const legalArtifact = createAppProducedPublicLegalTestArtifact();
const fixtureDirectory = await mkdtemp(resolve(tmpdir(), "patternly-public-legal-verify-"));
const legalFixturePath = resolve(fixtureDirectory, "public-legal.json");
await writeFile(legalFixturePath, `${JSON.stringify(legalArtifact, null, 2)}\n`);
process.env.PATTERNLY_PUBLIC_LEGAL_ARTIFACT_PATH = legalFixturePath;
process.env.PATTERNLY_PUBLIC_LEGAL_EXPECTED_FINGERPRINT = legalArtifact.sourceFingerprint;
const hosting = JSON.parse(await readFile(resolve(root, "firebase.json"), "utf8")).hosting;
const publicTracks = [
  ["coding-interview-dsa-problem-solving", "Coding Interview: DSA & Problem Solving"],
  ["backend-system-design-interview", "Backend System Design Interview"],
  ["object-oriented-design-interview", "Object-Oriented Design Interview"],
  ["frontend-system-design-interview", "Frontend System Design Interview"],
  ["google-cloud-associate-cloud-engineer", "Google Cloud Associate Cloud Engineer", "Independent study content. Not affiliated with or endorsed by Google."],
  ["aws-certified-solutions-architect-associate", "AWS Certified Solutions Architect - Associate", "Independent study content. Not affiliated with or endorsed by Amazon Web Services."],
  ["microsoft-azure-administrator-associate-az-104", "Microsoft Azure Administrator Associate AZ-104", "Independent study content. Not affiliated with or endorsed by Microsoft."],
  ["microsoft-azure-ai-fundamentals-ai-901", "Microsoft Azure AI Fundamentals AI-901", "Independent study content. Not affiliated with or endorsed by Microsoft."],
  ["claude-certified-architect-professional-certification", "Claude Certified Architect – Professional", "Independent study content. Not affiliated with or endorsed by Anthropic."],
];

async function files(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? files(path) : [path];
  }));
  return nested.flat();
}

assert.equal(hosting.public, "dist");
assert.equal(hosting.redirects, undefined, "Hosting must not redirect to an admin route.");
assert.equal(hosting.rewrites, undefined, "Hosting must not rewrite privacy routes.");
assert.equal(hosting.headers, undefined, "Admin noindex headers cannot substitute for exclusion.");

const builtFiles = await files(dist);
assert.ok(builtFiles.some((path) => path.endsWith("/index.html")));
assert.ok(builtFiles.some((path) => path.endsWith("/privacy.html")));
assert.ok(builtFiles.some((path) => path.endsWith("/terms.html")));
const accountDeletion = await readFile(builtFiles.find((path) => path.endsWith("/account-deletion.html")), "utf8");
for (const required of [/Delete your Patternly account/u, /mailto:privacy@patternly\.it/u, /What is kept, and for how long/u, /noindex, nofollow/u]) assert.match(accountDeletion, required);
assert.ok(!builtFiles.some((path) => path.endsWith("/admin.html")));
const textAssets = builtFiles.filter((path) => /\.(?:html|js|css|json|svg)$/u.test(path));
const builtText = (await Promise.all(textAssets.map((path) => readFile(path, "utf8")))).join("\n");
for (const forbidden of [
  /PrivacyRequestPage/u,
  /privacy-request/u,
  /AdminPage/u,
  /admin-report/u,
  /admin-auth/u,
  /Admin sign in/u,
  /VITE_ADMIN_/u,
  /Panel jest niedostępny/u,
]) assert.doesNotMatch(builtText, forbidden, `Public dist contains ${forbidden}.`);

// Firebase Auth ships only to the account-deletion page (sign-in to delete an account there):
// nothing another page can load, directly or through a lazy chunk, may contain it.
const scripts = await Promise.all(builtFiles.filter((path) => path.endsWith(".js")).map(async (path) => ({ name: path.slice(path.lastIndexOf("/") + 1), text: await readFile(path, "utf8") })));
for (const page of builtFiles.filter((path) => path.endsWith(".html") && !path.endsWith("/account-deletion.html"))) {
  const loaded = [await readFile(page, "utf8")];
  const seen = new Set();
  for (let index = 0; index < loaded.length; index += 1) {
    for (const script of scripts) {
      if (seen.has(script.name) || !loaded[index].includes(script.name)) continue;
      seen.add(script.name);
      loaded.push(script.text);
    }
  }
  assert.doesNotMatch(loaded.join("\n"), /firebase\/auth/u, `${page} can load Firebase Auth.`);
}

const sourceMain = await readFile(resolve(root, "src/main.jsx"), "utf8");
const sourceAdminMain = await readFile(resolve(root, "src/adminMain.jsx"), "utf8");
assert.match(sourceMain, /PublicPage/u);
assert.doesNotMatch(sourceMain, /AdminPage|PrivacyRequestPage|\.\/App/u);
assert.match(sourceAdminMain, /AdminPage/u);
assert.doesNotMatch(sourceAdminMain, /PublicPage|PrivacyRequestPage/u);

const ssr = await createServer({ root, mode: "local-test", appType: "custom", logLevel: "silent", server: { middlewareMode: true } });
try {
  const { PublicPage } = await ssr.ssrLoadModule("/src/pages/PublicPage.jsx");
  const html = renderToStaticMarkup(createElement(PublicPage));
  assert.match(html, /Build /u);
  assert.equal((html.match(/class="track-card"/gu) || []).length, 9);
  const renderedTrackIds = [...html.matchAll(/data-track-id="([^"]+)"/gu)].map((match) => match[1]);
  assert.equal(new Set(renderedTrackIds).size, publicTracks.length, "Public track IDs must be unique.");
  assert.deepEqual(renderedTrackIds, publicTracks.map(([id]) => id), "Public catalog IDs and ordering must match the reviewed mobile registry.");
  for (const [, title, disclaimer] of publicTracks) {
    assert.ok(html.includes(title.replaceAll("&", "&amp;")), `Public catalog is missing the reviewed track title: ${title}`);
    if (disclaimer) assert.ok(html.includes(disclaimer), `Public catalog is missing the independence note for: ${title}`);
  }
  assert.equal((html.match(/class="track-art"/gu) || []).length, 9);
  assert.equal((html.match(/role="radiogroup"/gu) || []).length, 1);
  assert.match(html, /Seller: &lt;script&gt;alert\(1\)&lt;\/script&gt;/u);
  assert.doesNotMatch(html, /<script>alert/u);
  assert.ok(html.includes(legalArtifact.publicLinks.privacyUrl));
  assert.ok(html.includes(legalArtifact.publicLinks.termsUrl));
  assert.ok(html.includes(legalArtifact.publicLinks.supportUrl));
  assert.doesNotMatch(html, /href="\/admin"|privacy-request/u);

  const { PublicLegalPage } = await ssr.ssrLoadModule("/src/pages/PublicLegalPage.jsx");
  const privacy = renderToStaticMarkup(createElement(PublicLegalPage, { document: "privacyPolicy" }));
  assert.match(privacy, /Privacy policy/u);
  assert.match(privacy, /test-2026-09-24/u);
  assert.ok(privacy.includes("Synthetic legal.privacy.controllerLegalName.en"));
  assert.ok(privacy.includes('href="/privacy"'));
  assert.ok(privacy.includes('href="/terms"'));
  assert.doesNotMatch(privacy, /<script>alert|onerror=/iu);
  const terms = renderToStaticMarkup(createElement(PublicLegalPage, { document: "termsOfService" }));
  assert.match(terms, /Terms of service/u);
  assert.match(terms, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/u);
  assert.doesNotMatch(terms, /<script>alert/u);
  const privacyPl = renderToStaticMarkup(createElement(PublicLegalPage, { document: "privacyPolicy", initialLocale: "pl" }));
  assert.match(privacyPl, /Polityka prywatności/u);
  assert.match(privacyPl, /lang="pl"/u);
  assert.match(privacyPl, /test-2026-09-24/u);
  assert.ok(privacyPl.includes("Synthetic legal.privacy.controllerLegalName.pl"));
  const termsPl = renderToStaticMarkup(createElement(PublicLegalPage, { document: "termsOfService", initialLocale: "pl" }));
  assert.match(termsPl, /Warunki korzystania/u);
  assert.match(termsPl, /lang="pl"/u);
  assert.match(termsPl, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/u);

  const allLocales = addSyntheticPublicLegalLocales(legalArtifact, ["de", "fr", "es", "it", "et"]);
  const localeSsr = await createServer({
    configFile: false,
    root,
    mode: "local-test",
    appType: "custom",
    logLevel: "silent",
    esbuild: { jsx: "automatic" },
    define: { __PATTERNLY_PUBLIC_LEGAL__: JSON.stringify(allLocales) },
    server: { middlewareMode: true },
  });
  try {
    const { PublicLegalPage: AllLocaleLegalPage } = await localeSsr.ssrLoadModule("/src/pages/PublicLegalPage.jsx");
    const germanPrivacy = renderToStaticMarkup(createElement(AllLocaleLegalPage, { document: "privacyPolicy", initialLocale: "de" }));
    assert.match(germanPrivacy, /Datenschutzerklärung/u);
    assert.match(germanPrivacy, /lang="de"/u);
    assert.match(germanPrivacy, /test-de-2026-09-24/u);
    assert.match(germanPrivacy, /<option value="et">Eesti<\/option>/u);
    const estonianTerms = renderToStaticMarkup(createElement(AllLocaleLegalPage, { document: "termsOfService", initialLocale: "et" }));
    assert.match(estonianTerms, /Kasutustingimused/u);
    assert.match(estonianTerms, /lang="et"/u);
    assert.match(estonianTerms, /test-et-2026-09-24/u);
  } finally { await localeSsr.close(); }
} finally { await ssr.close(); }

const local = await createServer({ root, mode: "local-test", logLevel: "silent", server: { host: "127.0.0.1", port: 0 } });
await local.listen();
try {
  const localUrl = local.resolvedUrls.local[0];
  const admin = await fetch(new URL("/admin", localUrl));
  assert.equal(admin.status, 200);
  assert.match(await admin.text(), /src="\/src\/adminMain\.jsx"/u);
  assert.equal((await fetch(new URL("/privacy-request", localUrl))).status, 404);
  for (const route of ["/privacy", "/terms"]) {
    const response = await fetch(new URL(route, localUrl));
    assert.equal(response.status, 200);
    assert.match(await response.text(), /publicLegalMain\.jsx/u);
  }
} finally { await local.close(); }

const publicPreview = await preview({ root, mode: "local-test", build: { outDir: dist }, logLevel: "silent", preview: { host: "127.0.0.1", port: 0 } });
try {
  const address = publicPreview.httpServer.address();
  const base = `http://127.0.0.1:${address.port}`;
  const home = await fetch(`${base}/`);
  assert.equal(home.status, 200);
  assert.match(await home.text(), /src="\/assets\/index-[^"]+\.js"/u);
  for (const path of ["/privacy.html", "/terms.html"]) {
    const response = await fetch(`${base}${path}`);
    assert.equal(response.status, 200);
    assert.match(await response.text(), /src="\/assets\/publicLegalMain-[^"]+\.js"/u);
  }
  for (const path of ["/admin", "/admin/", "/admin.html", "/privacy-request", "/privacy-request/example"]) {
    assert.equal((await fetch(`${base}${path}`, { redirect: "manual" })).status, 404, `${path} must be absent from the public preview.`);
  }
} finally { await new Promise((done) => publicPreview.httpServer.close(done)); }

await rm(fixtureDirectory, { recursive: true, force: true });
process.stdout.write("Public build, legal pages, locale content, route boundary, marketing render, and local admin entry verification passed.\n");

for (const [file, heading] of [['index.html', 'Build '], ['privacy.html', 'Privacy policy'], ['terms.html', 'Terms of service']]) {
  const html = await readFile(resolve(dist, file), 'utf8');
  assert.match(html, /<div id="root">.+<h1/su);
  assert.ok(html.includes(heading));
  assert.match(html, /name="description"/u);
  assert.match(html, /property="og:image"/u);
  assert.match(html, /rel="canonical"/u);
  assert.match(html, /name="robots" content="noindex, nofollow"/u);
  for (const match of html.matchAll(/(?:src|href)="(\/[^"#?]+)"/gu)) {
    if (/\.(svg|png|css|js|woff2)$/u.test(match[1])) await readFile(resolve(dist, `.${match[1]}`));
  }
}
for (const file of ['favicon.svg', 'favicon-32.png', 'apple-touch-icon.png', 'social-preview.png', '404.html']) await readFile(resolve(dist, file));
assert.match(await readFile(resolve(dist, 'robots.txt'), 'utf8'), /Disallow: \//u);
const sitemap = await readFile(resolve(dist, 'sitemap.xml'), 'utf8');
assert.equal((sitemap.match(/<loc>/gu) || []).length, 10);
for (const path of ["coding-interview", "backend-system-design-interview", "object-oriented-design-interview", "frontend-system-design-interview", "google-cloud-associate-cloud-engineer", "aws-solutions-architect-associate", "azure-az-104", "azure-ai-fundamentals-ai-901", "claude-architecture-practice"]) assert.ok(sitemap.includes(`https://patternly.it/tracks/${path}<`), path);
assert.doesNotMatch(sitemap, /privacy|terms/u, 'UNAPPROVED test legal must not be advertised in the sitemap.');
assert.doesNotMatch(sitemap, /admin|privacy-request/u);
assert.match(await readFile(resolve(dist, '404.html'), 'utf8'), /name="robots" content="noindex"/u);
process.stdout.write('Prerendered HTML, metadata, static assets and indexing boundaries passed.\n');
