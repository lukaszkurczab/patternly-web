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

// Returns human-readable mismatches between the sibling checkouts and the pin.
export function pinMismatches(pins = readPins()) {
  const problems = [];
  for (const key of Object.keys(siblings)) {
    const { cwd, head, dirty } = siblingState(key);
    if (head !== pins[key].sha) problems.push(`${key} (${cwd}) is at ${head}, pinned ${pins[key].sha}`);
    if (dirty) problems.push(`${key} (${cwd}) has uncommitted tracked changes on top of its commit`);
  }
  return problems;
}

export const pinAdvice = [
  "CI (verify) checks out exactly the commits in demo-source-pins.json.",
  "Check out the pinned commits (git -C ../patternly checkout <sha>, same for ../patternly-content),",
  "or deliberately bump the pin together with the snapshot in one PR: npm run bump:demo-pins.",
].join("\n");
