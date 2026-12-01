#!/usr/bin/env node
// Checks the review files in docs/reviews/ (run in CI on every pull request):
// - the name looks like YYYY-MM-DD-<document>.md, as the review tool exports it
// - it starts with "# Review: " and names a document that exists
// - its review-baseline comment, if present, is valid JSON
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(root, 'docs', 'reviews');
let failed = 0, count = 0;
const fail = (f, msg) => { failed++; console.log(`✗ docs/reviews/${f}: ${msg}`); };

if (existsSync(dir)) {
  for (const f of readdirSync(dir).filter(n => /\.md$/i.test(n))) {
    count++;
    const text = readFileSync(join(dir, f), 'utf8');
    if (!/^\d{4}-\d{2}-\d{2}-.+\.md$/.test(f)) fail(f, 'name should be YYYY-MM-DD-<document>.md, as exported by the review tool');
    if (!/^# Review: /m.test(text)) fail(f, 'missing the "# Review: " heading; export it from the review tool instead of writing it by hand');
    const doc = (/^- Document: `([^`]+)`/m.exec(text) || [])[1];
    if (!doc) fail(f, 'missing the "- Document: `path`" line');
    else if (!existsSync(join(root, doc))) fail(f, `reviews ${doc}, which does not exist`);
    for (const m of text.matchAll(/<!--\s*review-baseline\s+([\s\S]*?)-->/g)) {
      try {
        const b = JSON.parse(m[1]);
        if (!b || typeof b !== 'object' || Array.isArray(b)) throw new Error('not an object');
      } catch (e) { fail(f, 'review-baseline is not valid JSON (' + e.message + ')'); }
    }
  }
}
console.log(failed ? `\n${failed} problem(s) in ${count} review file(s)` : `${count} review file(s) OK`);
process.exit(failed ? 1 : 0);
