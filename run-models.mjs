#!/usr/bin/env node
// Asks each configured model to date filings in out/corpus.jsonl.
// Resume-safe: answers already in out/answers-<label>-<arm>.jsonl are skipped.
//
//   ANTHROPIC_API_KEY=... node run-models.mjs --config models.json --arm A|B|C|cutoff [--only LABEL] [--limit N] [--concurrency N]
//
// Arms (all preregistered in PREREGISTRATION.md):
//   A       dates redacted (primary condition), every item
//   B       dates + identities masked, every item (paired with A)
//   C       form fields only, every item (paired with A)
//   cutoff  condition A text with a simulated 2022-12-31 knowledge cutoff,
//           on stratified items filed 2023-01-01 .. 2026-05-31 (paired with A)
//
// models.json: [{ "label", "provider": "anthropic"|"openai_compatible", "model", "cutoff_month": "YYYY-MM", "request"?, "base_url"?, "key_env"? }]
// Settings follow the source protocol: no tools, no search, no retrieval, one
// fresh request per item, thinking off or at the lowest level each model allows.
// Keys are read from the environment only and never written to disk or logs.
import { readFile, appendFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { parseGuess, datingPrompt, cutoffPrompt } from './lib/redact.mjs';

const sha = s => createHash('sha256').update(s).digest('hex');
const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, all) => (v.startsWith('--') ? [...a, [v.slice(2), all[i + 1]?.startsWith('--') || all[i + 1] === undefined ? true : all[i + 1]]] : a), []));
const arm = args.arm ?? 'A';
if (!['A', 'B', 'C', 'cutoff'].includes(arm)) throw new Error('--arm must be A, B, C or cutoff');
const limit = args.limit ? Number(args.limit) : Infinity;
const concurrency = Number(args.concurrency ?? 4);
const models = JSON.parse(await readFile(args.config ?? 'models.json', 'utf8')).filter(m => !args.only || m.label === args.only);
if (!models.length) throw new Error('no model matches --only ' + args.only);
const corpus = (await readFile(new URL('./out/corpus.jsonl', import.meta.url), 'utf8')).trim().split('\n').map(l => JSON.parse(l));
export const CUTOFF_ARM_FROM = '2023-01-01', CUTOFF_ARM_TO = '2026-05-31', SIMULATED_CUTOFF = '2022-12-31';
const items = (arm === 'cutoff'
  ? corpus.filter(i => i.cohort === 'stratified' && i.filed_date >= CUTOFF_ARM_FROM && i.filed_date <= CUTOFF_ARM_TO)
  : corpus).slice(0, limit);
const promptFor = it => arm === 'cutoff' ? cutoffPrompt(it.text_A, SIMULATED_CUTOFF) : datingPrompt(it['text_' + arm]);
await mkdir(new URL('./out/', import.meta.url), { recursive: true });

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function call(m, prompt) {
  for (let attempt = 0; attempt < 6; attempt++) {
    let res;
    try {
      if (m.provider === 'anthropic') {
        // m.request carries the per-model "lowest thinking" settings (models.example.json).
        // Thinking counts toward max_tokens, so leave room; only text blocks are kept.
        res = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY ?? '', 'anthropic-version': '2023-06-01' },
          body: JSON.stringify({ model: m.model, max_tokens: 4000, ...(m.request ?? {}), messages: [{ role: 'user', content: prompt }] }),
          signal: AbortSignal.timeout(180000),
        });
        if (res.ok) {
          const j = await res.json();
          return { text: (j.content ?? []).filter(c => c.type === 'text').map(c => c.text).join(''), usage: j.usage ?? null, served_model: j.model ?? null, stop_reason: j.stop_reason ?? null };
        }
      } else if (m.provider === 'openai_compatible') {
        res = await fetch(m.base_url.replace(/\/$/, '') + '/chat/completions', {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (process.env[m.key_env] ?? '') },
          body: JSON.stringify({ model: m.model, ...(m.request ?? {}), messages: [{ role: 'user', content: prompt }] }),
          signal: AbortSignal.timeout(180000),
        });
        if (res.ok) { const j = await res.json(); return { text: j.choices?.[0]?.message?.content ?? '', usage: j.usage ?? null, served_model: j.model ?? null, stop_reason: j.choices?.[0]?.finish_reason ?? null }; }
      } else throw new Error('unknown provider ' + m.provider);
      // Retry policy (published): only rate limits, timeouts and server errors are retried.
      if (![408, 409, 429, 500, 502, 503, 504, 529].includes(res.status)) return { error: 'http_' + res.status };
    } catch (e) { if (attempt === 5) return { error: e?.name ?? 'fetch_error' }; }
    await sleep(Math.min(60000, 2000 * 2 ** attempt));
  }
  return { error: 'retries_exhausted' };
}

for (const m of models) {
  const file = new URL(`./out/answers-${m.label}-${arm}.jsonl`, import.meta.url);
  // A transport failure (error set) is asked again on the next pass; scoring
  // keeps the last line per item, so a later answer replaces the failure.
  const done = new Set(existsSync(file) ? (await readFile(file, 'utf8')).trim().split('\n').filter(Boolean).map(l => JSON.parse(l)).filter(a => !a.error).map(a => a.item_id) : []);
  const todo = items.filter(i => !done.has(i.item_id));
  console.log(`${m.label} (arm ${arm}): ${done.size} done, ${todo.length} to go`);
  let next = 0, n = 0;
  await Promise.all(Array.from({ length: concurrency }, async () => {
    while (next < todo.length) {
      const it = todo[next++];
      const prompt = promptFor(it);
      const r = await call(m, prompt);
      await appendFile(file, JSON.stringify({ item_id: it.item_id, label: m.label, model: m.model, served_model: r.served_model ?? null, arm,
        prompt_sha256: sha(prompt), request_settings: m.request ?? {}, asked_at: new Date().toISOString(),
        guess: r.error ? null : parseGuess(r.text), raw: r.text ?? null, stop_reason: r.stop_reason ?? null, error: r.error ?? null, usage: r.usage ?? null }) + '\n');
      if (++n % 50 === 0) console.log(`  ${m.label}: ${n}/${todo.length}`);
    }
  }));
}
console.log('done');
