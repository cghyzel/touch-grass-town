// Fails if any requirement ID in SPEC.md is not named by at least one test.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const spec = readFileSync("SPEC.md", "utf8");
const required = [...spec.matchAll(/\*\*([A-Z]{2,3}-\d+)\b/g)].map((m) => m[1]);

function files(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : p.endsWith(".ts") ? [p] : [];
  });
}

const covered = new Set();
for (const file of files("tests")) {
  const src = readFileSync(file, "utf8");
  for (const m of src.matchAll(/\b(?:it|test)\(\s*(["'`])(.*?)\1/g)) {
    for (const id of m[2].match(/[A-Z]{2,3}-\d+/g) ?? []) covered.add(id);
  }
}

const missing = required.filter((id) => !covered.has(id));
const unknown = [...covered].filter((id) => !required.includes(id));
console.log(
  `Spec coverage: ${required.length - missing.length}/${required.length} requirements have tests.`,
);
if (unknown.length) console.log(`Tests name IDs not in SPEC.md: ${unknown.join(", ")}`);
if (missing.length) {
  console.error(`Missing tests for: ${missing.join(", ")}`);
  process.exit(1);
}
if (unknown.length) process.exit(1);
