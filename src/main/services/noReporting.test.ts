import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import test from "node:test";

const ROOT = process.cwd();

// This fork sends no crash or usage reports. A merge from upstream can bring
// the SDK back, so the sources and the dependencies are checked.
test("no reporting SDK is a dependency or is imported", () => {
  const manifest = readFileSync(path.join(ROOT, "package.json"), "utf8");
  assert.doesNotMatch(manifest, /"@sentry\//);
  const files = readdirSync(path.join(ROOT, "src"), { recursive: true, encoding: "utf8" })
    .filter((file) => /\.(?:ts|tsx|js|mjs)$/.test(file) && !file.endsWith("noReporting.test.ts"));
  assert.ok(files.length > 1000);
  const found = files.filter((file) => /from "@sentry\/|require\("@sentry\/|ingest\.(?:\w+\.)?sentry\.io/.test(readFileSync(path.join(ROOT, "src", file), "utf8")));
  assert.deepEqual(found, []);
});
