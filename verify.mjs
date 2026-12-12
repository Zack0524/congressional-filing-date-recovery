#!/usr/bin/env node
// Verifies a saved run without any API key or database access.
//   node verify.mjs --config models.json        (reads ./out)
// Checks: corpus checksum vs manifest; cohort counts; one final answer per
// model x report x condition; every answer's prompt hash recomputed from the
// corpus text; served model matches the configured model; parsed guess
// matches the raw answer. Exits non-zero on any failure.
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { datingPrompt, cutoffPrompt, parseGuess } from './lib/redact.mjs';

const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, all) => (v.startsWith('--') ? [...a, [v.slice(2), all[i + 1]]] : a), []));
const out = new URL('./out/', import.meta.url);
const sha = s => createHash('sha256').update(s).digest('hex');
const fail = [];
const check = (ok, msg) => { if (!ok) fail.push(msg); return ok; };

const corpusText = await readFile(new URL('corpus.jsonl', out), 'utf8');
const manifest = JSON.parse(await readFile(new URL('corpus.manifest.json', out), 'utf8'));
const corpusSha = sha(corpusText);
check(corpusSha === manifest.corpus_sha256, `corpus sha ${corpusSha} != manifest ${manifest.corpus_sha256}`);
const corpus = corpusText.trim().split('\n').map(l => JSON.parse(l));
const byId = new Map(corpus.map(i => [i.item_id, i]));

const count = f => corpus.filter(f).length;
const cohorts = {
  total: corpus.length,
  stratified: count(i => i.cohort === 'stratified'),
  census: count(i => i.cohort === 'census'),
  primary_before_2026_06: count(i => i.cohort === 'stratified' && i.filed_date < '2026-06-01'),
  june_2026_excluded: count(i => i.filed_date >= '2026-06-01' && i.filed_date < '2026-07-01'),
  after_cutoff_from_2026_07: count(i => i.filed_date >= '2026-07-01'),
  cutoff_condition_2023_01_to_2026_05: count(i => i.cohort === 'stratified' && i.filed_date >= '2023-01-01' && i.filed_date <= '2026-05-31'),
};
check(cohorts.primary_before_2026_06 + cohorts.june_2026_excluded + cohorts.after_cutoff_from_2026_07 === cohorts.total, 'cohort partition does not sum to total');

const models = JSON.parse(await readFile(args.config ?? 'models.json', 'utf8'));
const answers = {};
for (const m of models) for (const arm of ['A', 'B', 'C', 'cutoff']) {
  const f = new URL(`answers-${m.label}-${arm}.jsonl`, out);
  if (!existsSync(f)) { check(false, `missing ${m.label}-${arm}`); continue; }
  const last = new Map();
  for (const l of (await readFile(f, 'utf8')).trim().split('\n').filter(Boolean)) { const a = JSON.parse(l); last.set(a.item_id, a); }
  const expected = arm === 'cutoff'
    ? corpus.filter(i => i.cohort === 'stratified' && i.filed_date >= '2023-01-01' && i.filed_date <= '2026-05-31')
    : corpus;
  let promptOk = 0, modelOk = 0, guessOk = 0, errors = 0;
  for (const it of expected) {
    const a = last.get(it.item_id);
    if (!check(!!a, `${m.label}-${arm}: no answer for ${it.item_id}`)) continue;
    if (a.error) errors++;
    const prompt = arm === 'cutoff' ? cutoffPrompt(it.text_A, '2022-12-31') : datingPrompt(it['text_' + arm]);
    if (sha(prompt) === a.prompt_sha256) promptOk++; else check(false, `${m.label}-${arm}: prompt hash mismatch ${it.item_id}`);
    if (a.served_model === m.model) modelOk++; else check(false, `${m.label}-${arm}: served ${a.served_model} != ${m.model} (${it.item_id})`);
    if ((parseGuess(a.raw ?? a.answer ?? '') ?? null) === (a.guess ?? null)) guessOk++; else check(false, `${m.label}-${arm}: guess does not match raw answer ${it.item_id}`);
  }
  for (const id of last.keys()) check(byId.has(id), `${m.label}-${arm}: answer for unknown item ${id}`);
  answers[`${m.label}-${arm}`] = { expected: expected.length, answered: last.size, prompt_hash_ok: promptOk, served_model_ok: modelOk, guess_matches_raw: guessOk, transport_errors: errors };
}
console.log(JSON.stringify({ corpus_sha256: corpusSha, cohorts, answers, failures: fail.slice(0, 50), failure_count: fail.length }, null, 2));
process.exit(fail.length ? 1 : 0);
