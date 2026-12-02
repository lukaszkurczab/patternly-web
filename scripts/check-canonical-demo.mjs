import { spawnSync } from "node:child_process";
import { pinAdvice, pinMismatches, siblings } from "./demo-source-pins.mjs";

const args = process.argv.slice(2);
const write = args.includes("--write");
if (args.some((argument) => argument !== "--write") || new Set(args).size !== args.length) {
  throw new Error("Usage: check-canonical-demo.mjs [--write]");
}
// The snapshot is defined against the APP/CONTENT commits in demo-source-pins.json.
// Siblings elsewhere are reported up front; the exporter comparison stays decisive.
const mismatches = pinMismatches();
if (write && mismatches.length) {
  throw new Error(`Refusing to regenerate the demo snapshot away from its pin:\n${mismatches.map((m) => `  - ${m}`).join("\n")}\n${pinAdvice}`);
}
if (mismatches.length) {
  console.warn(`Warning: demo sources are not at demo-source-pins.json:\n${mismatches.map((m) => `  - ${m}`).join("\n")}`);
}
const exporterArgs = write ? [] : ["--check"];
const result = spawnSync(process.execPath, ["--import", "tsx", "scripts/exportPublicDemo.mjs", ...exporterArgs], {
  cwd: siblings.app,
  stdio: "inherit",
});
if (result.error) throw result.error;
if (result.status !== 0 && mismatches.length) console.error(`The demo check ran against unpinned sources.\n${pinAdvice}`);
process.exitCode = result.status ?? 1;
