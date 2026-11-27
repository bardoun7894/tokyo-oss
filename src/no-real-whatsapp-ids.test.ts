// Fails when a real-looking WhatsApp ID is committed. Every tracked text file is
// scanned, tests and fixtures included: an ID passes only when its digits match
// one of the obviously fake forms below. Use one of those in new tests.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "child_process";
import { readFileSync } from "fs";
import { join } from "path";

const JID = /(?<![\d])(\d{6,}(?:-\d{6,})?)(?::\d+)?@(lid|g\.us|s\.whatsapp\.net)\b/g;

const FAKE: RegExp[] = [
  /^1555010\d{4}$/, // 555 test range, e.g. 15550106409@lid
  /^120363000+\d{0,3}$/, // group, e.g. 120363000000000001@g.us
  /^21260{2,}\d{0,4}$/, // e.g. 212600000000@s.whatsapp.net
  /^212611223344$/,
  /^123456789$/,
  /^100200$/,
];

export function findRealIds(files: { path: string; text: string }[]): string[] {
  const hits: string[] = [];
  for (const { path, text } of files) {
    for (const m of text.matchAll(JID)) {
      if (!FAKE.some((re) => re.test(m[1]))) hits.push(`${path}: ${m[0]}`);
    }
  }
  return hits;
}

function trackedFiles(): { path: string; text: string }[] | null {
  let root: string;
  try {
    root = execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd: __dirname, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return null; // not a git checkout (tarball, npm pack)
  }
  const paths = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).split("\0").filter(Boolean);
  const out: { path: string; text: string }[] = [];
  for (const p of paths) {
    let buf: Buffer;
    try { buf = readFileSync(join(root, p)); } catch { continue; } // deleted in the working tree
    if (buf.includes(0)) continue; // binary
    out.push({ path: p, text: buf.toString("utf8") });
  }
  return out;
}

test("the scanner flags real-looking IDs and passes the fake forms", () => {
  // Made-up values, split so this file does not trip its own scan.
  const at = "@";
  const real = [`987654321098765${at}lid`, `120363987654321098${at}g.us`, `447700900123:17${at}s.whatsapp.net`, `447700900123-1600000000${at}g.us`];
  const fake = [`15550106409${at}lid`, `120363000000000001${at}g.us`, `212600000999${at}s.whatsapp.net`, `212611223344:17${at}s.whatsapp.net`, `123456789${at}lid`, `100200${at}s.whatsapp.net`];
  const hits = findRealIds([{ path: "a.ts", text: real.join(" ") }, { path: "b.ts", text: fake.join(" ") }]);
  assert.deepEqual(hits, real.map((id) => `a.ts: ${id}`));
});

test("no real-looking WhatsApp ID in any tracked file", (t) => {
  const files = trackedFiles();
  if (!files) return t.skip("not a git checkout");
  const hits = findRealIds(files);
  assert.deepEqual(hits, [], `Replace these with a fake ID (e.g. 15550100001@lid):\n${hits.join("\n")}`);
});
