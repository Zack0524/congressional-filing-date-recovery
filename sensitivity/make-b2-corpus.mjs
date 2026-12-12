#!/usr/bin/env node
// Post-hoc sensitivity condition B2 (NOT preregistered; added 2026-12-12 after review).
// B2 = condition B with the asset-class label removed for every year
// ("Asset 3 (equity)" -> "Asset 3"). Built from the frozen study corpus, so the
// reports and every other field are identical to B. Primary set only
// (stratified reports filed before 2026-06-01).
//   node make-b2-corpus.mjs <study corpus.jsonl> <expected sha256> <output corpus.jsonl>
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const [src, expected, dst] = process.argv.slice(2);
if (!src || !expected || !dst) throw new Error('usage: make-b2-corpus.mjs <corpus.jsonl> <sha256> <out.jsonl>');
const sha = s => createHash('sha256').update(s).digest('hex');
const text = await readFile(src, 'utf8');
assert.equal(sha(text), expected, 'study corpus checksum mismatch');

export const withoutAssetClass = t => t.replace(/(\| Asset \d+) \([^()\n|]*\)/g, '$1');
// Self-check on a known line shape.
assert.equal(withoutAssetClass('1. buy | Asset 3 (government security) | $1,001 - $15,000 | owner: self'), '1. buy | Asset 3 | $1,001 - $15,000 | owner: self');

const out = [];
let changed = 0;
for (const line of text.trim().split('\n')) {
  const it = JSON.parse(line);
  if (!(it.cohort === 'stratified' && it.filed_date < '2026-06-01')) continue;
  const b2 = withoutAssetClass(it.text_B);
  assert.ok(!/\| Asset \d+ \(/.test(b2), 'asset class left in ' + it.item_id);
  if (b2 !== it.text_B) changed++;
  out.push(JSON.stringify({ ...it, text_B: b2 }));
}
const body = out.join('\n') + '\n';
await writeFile(dst, body);
console.log(JSON.stringify({ condition: 'B2', items: out.length, items_changed: changed, source_corpus_sha256: expected, b2_corpus_sha256: sha(body) }));
