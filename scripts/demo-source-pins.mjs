// Single source of truth for the APP and CONTENT commits that produce
// src/generated/demoQuestions.json. CI checks out exactly these commits;
// local checks refuse to compare the snapshot against any other revision.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const webRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const pinsPath = resolve(webRoot, "demo-source-pins.json");
export const siblings = Object.freeze({
  app: resolve(webRoot, "../patternly"),
  content: resolve(process.env.PATTERNLY_CONTENT_CURRENT_ROOT ?? resolve(webRoot, "../patternly-content")),
});
const SHA = /^[0-9a-f]{40}$/u;

export function readPins() {
  const pins = JSON.parse(readFileSync(pinsPath, "utf8"));
  for (const key of Object.keys(siblings)) {
    if (typeof pins[key]?.repository !== "string" || !SHA.test(pins[key]?.sha ?? "")) {
      throw new Error(`demo-source-pins.json: "${key}" needs a repository and a full 40-character sha.`);
    }
  }
  return pins;
}

export function writePins(pins) {
  writeFileSync(pinsPath, `${JSON.stringify(pins, null, 2)}\n`);
}

const git = (cwd, ...args) => execFileSync("git", ["-C", cwd, ...args], { encoding: "utf8" }).trim();

export function siblingState(key) {
  const cwd = siblings[key];
  return { cwd, head: git(cwd, "rev-parse", "HEAD"), dirty: git(cwd, "status", "--porcelain", "--untracked-files=no") };
}

export function assertSiblingsAtPins(pins = readPins()) {
  const problems = [];
  for (const key of Object.keys(siblings)) {
    const { cwd, head, dirty } = siblingState(key);
    if (head !== pins[key].sha) problems.push(`${key} (${cwd}) is at ${head}, pinned ${pins[key].sha}`);
    // Uncommitted edits are reported, not fatal: the exporter check itself still
    // fails if they change the snapshot inputs.
    if (dirty) console.warn(`Warning: ${key} (${cwd}) has uncommitted tracked changes on top of the pinned commit.`);
  }
  if (problems.length) {
    throw new Error([
      "Demo sources do not match demo-source-pins.json:",
      ...problems.map((p) => `  - ${p}`),
      "Check out the pinned commits (git -C ../patternly checkout <sha>, same for ../patternly-content),",
      "or deliberately bump the pin together with the snapshot: npm run bump:demo-pins.",
    ].join("\n"));
  }
}
