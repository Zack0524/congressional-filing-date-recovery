#!/usr/bin/env node
// Post-hoc B2 (NOT preregistered): the same three input-to-output checks that
// verify.mjs runs on the original study, applied to the B2 answers.
//   node sensitivity/verify-b2.mjs <study corpus.jsonl> <answers-A-large-B2.jsonl> <models.json>
// Exits non-zero on any failure. No network, no API key, no database.
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { datingPrompt, parseGuess } from '../lib/redact.mjs';

const [corpusPath, answersPath, modelsPath] = process.argv.slice(2);
if (!corpusPath || !answersPath || !modelsPath) throw new Error('usage: verify-b2.mjs <corpus.jsonl> <answers-A-large-B2.jsonl> <models.json>');
const sha = s => createHash('sha256').update(s).digest('hex');
const CORPUS_SHA = 'dbba32ecdd14669bf7ef05f7ff48d84811f3ca06478cd60831749fd4e0a98360';
// Same rule as make-b2-corpus.mjs.
const withoutAssetClass = t => t.replace(/(\| Asset \d+) \([^()\n|]*\)/g, '$1');

const corpusText = await readFile(corpusPath, 'utf8');
const failures = [];
if (sha(corpusText) !== CORPUS_SHA) failures.push('study corpus checksum mismatch');
const primary = new Map();
for (const line of corpusText.trim().split('\n')) {
  const it = JSON.parse(line);
  if (it.cohort === 'stratified' && it.filed_date < '2026-06-01') primary.set(it.item_id, it);
}
const models = JSON.parse(await readFile(modelsPath, 'utf8'));
const large = (models.models ?? models).find(m => m.label === 'A-large');
if (!large) throw new Error('A-large not in models file');

const last = new Map();
let lines = 0, transportErrors = 0;
for (const line of (await readFile(answersPath, 'utf8')).trim().split('\n')) {
  const a = JSON.parse(line); lines++;
  if (a.error) transportErrors++;
  last.set(a.item_id, a); // last answer per item wins, as in the scorer
}
let promptOk = 0, modelOk = 0, guessOk = 0, unknown = 0;
for (const [id, a] of last) {
  const it = primary.get(id);
  if (!it) { unknown++; failures.push(`answer for item outside the primary set: ${id}`); continue; }
  const prompt = datingPrompt(withoutAssetClass(it.text_B));
  if (sha(prompt) === a.prompt_sha256) promptOk++; else failures.push(`prompt hash mismatch ${id}`);
  if (a.served_model === large.model) modelOk++; else failures.push(`served ${a.served_model} != ${large.model} (${id})`);
  if ((parseGuess(a.raw ?? '') ?? null) === (a.guess ?? null)) guessOk++; else failures.push(`guess does not match raw answer ${id}`);
}
const missing = [...primary.keys()].filter(id => !last.has(id));
for (const id of missing) failures.push(`no B2 answer for ${id}`);
const out = {
  condition: 'B2 (post-hoc, not preregistered)',
  primary_items: primary.size, answer_lines: lines, final_answers: last.size,
  missing: missing.length, outside_primary: unknown, transport_errors_in_any_line: transportErrors,
  prompt_hash_ok: promptOk, served_model_ok: modelOk, guess_matches_raw: guessOk,
  configured_model: large.model, failures: failures.length,
};
console.log(JSON.stringify(out, null, 2));
if (failures.length) { console.error(failures.slice(0, 20).join('\n')); process.exit(1); }
