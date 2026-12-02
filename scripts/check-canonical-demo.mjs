import { spawnSync } from "node:child_process";
import { assertSiblingsAtPins, siblings } from "./demo-source-pins.mjs";

const args = process.argv.slice(2);
const write = args.includes("--write");
if (args.some((argument) => argument !== "--write") || new Set(args).size !== args.length) {
  throw new Error("Usage: check-canonical-demo.mjs [--write]");
}
// The snapshot is only meaningful against the pinned APP/CONTENT commits.
assertSiblingsAtPins();
const exporterArgs = write ? [] : ["--check"];
const result = spawnSync(process.execPath, ["--import", "tsx", "scripts/exportPublicDemo.mjs", ...exporterArgs], {
  cwd: siblings.app,
  stdio: "inherit",
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
