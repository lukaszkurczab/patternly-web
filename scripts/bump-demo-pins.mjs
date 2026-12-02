// Deliberate pin bump: record the current sibling APP/CONTENT commits in
// demo-source-pins.json and regenerate the demo snapshot from them. Commit
// both files in one PR; never regenerate the snapshot without moving the pin.
import { execFileSync, spawnSync } from "node:child_process";
import { readPins, siblingState, siblings, webRoot, writePins } from "./demo-source-pins.mjs";

const pins = readPins();
for (const key of Object.keys(siblings)) {
  const { cwd, head, dirty } = siblingState(key);
  if (dirty) throw new Error(`${key} (${cwd}) has uncommitted tracked changes; commit or discard them first.`);
  const remote = execFileSync("git", ["-C", cwd, "branch", "-r", "--contains", head], { encoding: "utf8" }).trim();
  if (!remote) throw new Error(`${key} commit ${head} is not on any remote branch; CI could not check it out. Push it first.`);
  pins[key].sha = head;
}
writePins(pins);
const result = spawnSync(process.execPath, ["scripts/check-canonical-demo.mjs", "--write"], { cwd: webRoot, stdio: "inherit" });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
