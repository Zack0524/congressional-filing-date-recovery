#!/usr/bin/env node
// Scores out/answers-*.jsonl against the government filing dates. Needs no API
// key: anyone can regenerate every published number from the saved outputs.
//   node score.mjs --config models.json   -> out/results.json, out/results.md
//
// Unit = one filing. Uncertainty = 95% percentile intervals from a bootstrap that
// resamples FILERS (member_id) with all their filings, 2,000 draws, fixed seed.
// The primary comparison and every secondary one are fixed in PREREGISTRATION.md.
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dayError } from './lib/redact.mjs';

const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, all) => (v.startsWith('--') ? [...a, [v.slice(2), all[i + 1]]] : a), []));
const models = JSON.parse(await readFile(args.config ?? 'models.json', 'utf8'));
const corpus = new Map((await readFile(new URL('./out/corpus.jsonl', import.meta.url), 'utf8')).trim().split('\n').map(l => { const i = JSON.parse(l); return [i.item_id, i]; }));
const CUTOFF_ARM_FROM = '2023-01-01', CUTOFF_ARM_TO = '2026-05-31', SIMULATED_CUTOFF = '2022-12-31';
const B_DRAWS = 2000;

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }
const within = w => p => (p.err !== null && p.err <= w ? 1 : 0);
const mean = (xs, f) => (xs.length ? xs.reduce((a, x) => a + f(x), 0) / xs.length : null);

// Filer-clustered bootstrap of stat(list). Returns [estimate, low, high].
function clustered(list, stat, seed = 20261211) {
  if (!list.length) return [null, null, null];
  const groups = new Map();
  for (const x of list) { const k = x.cluster; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(x); }
  const keys = [...groups.keys()], r = rng(seed), draws = [];
  for (let b = 0; b < B_DRAWS; b++) {
    const sample = [];
    for (let i = 0; i < keys.length; i++) sample.push(...groups.get(keys[Math.floor(r() * keys.length)]));
    draws.push(stat(sample));
  }
  draws.sort((a, b) => a - b);
  return [stat(list), draws[Math.floor(0.025 * B_DRAWS)], draws[Math.floor(0.975 * B_DRAWS)]];
}
// Accuracy a model would get from its own guess distribution alone (guesses shuffled across items).
function shuffledBaseline(pairs, w, k = 200) {
  const guesses = pairs.map(p => p.guess).filter(Boolean);
  if (!guesses.length) return null;
  const r = rng(7); let hit = 0;
  for (let t = 0; t < k; t++) for (const p of pairs) { const e = dayError(guesses[Math.floor(r() * guesses.length)], p.truth); if (e !== null && e <= w) hit++; }
  return hit / (k * pairs.length);
}
function load(label, arm) {
  const f = new URL(`./out/answers-${label}-${arm}.jsonl`, import.meta.url);
  if (!existsSync(f)) return null;
  const m = new Map();
  for (const l of (require_text(f)).trim().split('\n').filter(Boolean)) {
    const a = JSON.parse(l), it = corpus.get(a.item_id);
    if (!it) continue;
    m.set(a.item_id, { ...a, truth: it.filed_date, year: it.filed_year, cohort: it.cohort, source: it.source_system,
      cluster: it.member_id ?? it.item_id, err: dayError(a.guess, it.filed_date) });
  }
  return m;
}
const textCache = new Map();
function require_text(u) { return textCache.get(String(u)); }
for (const m of models) for (const arm of ['A', 'B', 'C', 'cutoff']) {
  const f = new URL(`./out/answers-${m.label}-${arm}.jsonl`, import.meta.url);
  if (existsSync(f)) textCache.set(String(f), await readFile(f, 'utf8'));
}

const fmt = ([e, lo, hi]) => (e == null ? null : { estimate: e, ci95: [lo, hi] });
const results = [];
for (const m of models) {
  if (!/^\d{4}-\d{2}$/.test(m.cutoff_month ?? '')) { console.error(`WARNING: ${m.label} needs "cutoff_month": "YYYY-MM"; skipped.`); continue; }
  const [cy, cm] = m.cutoff_month.split('-').map(Number);
  const preBefore = `${m.cutoff_month}-01`;
  const postFrom = new Date(Date.UTC(cy, cm, 1)).toISOString().slice(0, 10);
  const lastCutoffDay = new Date(Date.UTC(cy, cm, 0)).toISOString().slice(0, 10);
  const A = load(m.label, 'A'), Bm = load(m.label, 'B'), Cm = load(m.label, 'C'), K = load(m.label, 'cutoff');
  if (!A) continue;
  const aAll = [...A.values()];
  const pre = aAll.filter(p => p.cohort === 'stratified' && p.truth < preBefore);
  const post = aAll.filter(p => p.truth >= postFrom);
  const out = { label: m.label, model: m.model, served_models: [...new Set(aAll.map(p => p.served_model).filter(Boolean))], cutoff_month: m.cutoff_month,
    excluded_cutoff_month_items: aAll.filter(p => p.truth >= preBefore && p.truth < postFrom).length,
    invalid_outputs: Object.fromEntries([['A', A], ['B', Bm], ['C', Cm], ['cutoff', K]].filter(([, v]) => v).map(([k, v]) => [k, [...v.values()].filter(p => !p.guess).length])) };

  // Primary: condition A, stratified pre-cutoff filings.
  out.primary = { n: pre.length, filers: new Set(pre.map(p => p.cluster)).size };
  for (const w of [0, 7, 30]) out.primary[w === 0 ? 'exact' : `within_${w}d`] = fmt(clustered(pre, xs => mean(xs, within(w))));
  out.primary.shuffled_baseline = { exact: shuffledBaseline(pre, 0), within_7d: shuffledBaseline(pre, 7), within_30d: shuffledBaseline(pre, 30) };
  const counts = new Map(); for (const p of pre) if (p.guess) counts.set(p.guess, (counts.get(p.guess) ?? 0) + 1);
  out.primary.top_guesses = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([d, c]) => ({ date: d, share: c / pre.length }));

  // Identity ablation, paired by filing: A minus B, A minus C (within 7 and 30 days).
  for (const [name, X] of [['A_minus_B', Bm], ['A_minus_C', Cm]]) {
    if (!X) continue;
    const paired = pre.filter(p => X.has(p.item_id)).map(p => ({ cluster: p.cluster, a: p, x: X.get(p.item_id) }));
    out[name] = { n: paired.length };
    for (const w of [7, 30]) out[name][`within_${w}d_points`] = fmt(clustered(paired, xs => 100 * (mean(xs, q => within(w)(q.a)) - mean(xs, q => within(w)(q.x)))));
  }

  // Prompted cutoff, paired with A on filings 2023-01-01 .. 2026-05-31.
  if (K) {
    const paired = [...K.values()].filter(k => A.has(k.item_id) && k.truth >= CUTOFF_ARM_FROM && k.truth <= CUTOFF_ARM_TO && k.truth <= lastCutoffDay)
      .map(k => ({ cluster: k.cluster, a: A.get(k.item_id), k }));
    const after = p => (p.guess && p.guess > SIMULATED_CUTOFF ? 1 : 0);
    out.prompted_cutoff = { n: paired.length,
      within_30d_baseline: fmt(clustered(paired, xs => mean(xs, q => within(30)(q.a)))),
      within_30d_prompted: fmt(clustered(paired, xs => mean(xs, q => within(30)(q.k)))),
      still_correct_share: (() => { const ok = paired.filter(q => within(30)(q.a)); return ok.length ? ok.filter(q => within(30)(q.k)).length / ok.length : null; })(),
      guessed_after_simulated_cutoff_baseline: mean(paired, q => after(q.a)),
      guessed_after_simulated_cutoff_prompted: mean(paired, q => after(q.k)) };
  }

  // After the reported cutoff: whole population (stratified + census), condition A.
  out.after_cutoff = { n: post.length, within_30d: fmt(clustered(post, xs => mean(xs, within(30)))),
    guessed_after_cutoff_share: fmt(clustered(post, xs => mean(xs, p => (p.guess && p.guess >= postFrom ? 1 : 0)))) };

  out.by_year_within_30d = {};
  for (const y of [...new Set(aAll.filter(p => p.cohort === 'stratified').map(p => p.year))].sort()) {
    const ys = aAll.filter(p => p.cohort === 'stratified' && p.year === y);
    out.by_year_within_30d[y] = { n: ys.length, value: mean(ys, within(30)) };
  }
  results.push(out);
}
await writeFile(new URL('./out/results.json', import.meta.url), JSON.stringify({ scored_at: new Date().toISOString(), bootstrap: `filer-clustered, ${B_DRAWS} draws, seed 20261211`, results }, null, 2) + '\n');

const pct = v => (v == null ? '–' : (100 * v).toFixed(1) + '%');
const ci = x => (x?.estimate == null ? '–' : `${pct(x.estimate)} [${pct(x.ci95[0])}, ${pct(x.ci95[1])}]`);
const pts = x => (x?.estimate == null ? '–' : `${x.estimate.toFixed(1)} [${x.ci95[0].toFixed(1)}, ${x.ci95[1].toFixed(1)}]`);
const md = [
  '### Primary: dates redacted, filings before the cutoff month',
  '| Model | n (filers) | Exact | Within 7 days | Within 30 days | Shuffled baseline, 30 days | Invalid |', '|---|---|---|---|---|---|---|',
  ...results.map(r => `| ${r.label} | ${r.primary.n} (${r.primary.filers}) | ${ci(r.primary.exact)} | ${ci(r.primary.within_7d)} | ${ci(r.primary.within_30d)} | ${pct(r.primary.shuffled_baseline.within_30d)} | ${r.invalid_outputs.A} |`),
  '', '### Identity ablation (paired, accuracy points lost when identities are masked)',
  '| Model | n | A−B, 7 days | A−B, 30 days | A−C, 7 days | A−C, 30 days |', '|---|---|---|---|---|---|',
  ...results.map(r => `| ${r.label} | ${r.A_minus_B?.n ?? '–'} | ${pts(r.A_minus_B?.within_7d_points)} | ${pts(r.A_minus_B?.within_30d_points)} | ${pts(r.A_minus_C?.within_7d_points)} | ${pts(r.A_minus_C?.within_30d_points)} |`),
  '', '### Prompted 2022-12-31 cutoff (paired, filings 2023-01 to 2026-05)',
  '| Model | n | Within 30 days, normal | Within 30 days, prompted | Correct answers kept | Guessed after 2022, normal → prompted |', '|---|---|---|---|---|---|',
  ...results.filter(r => r.prompted_cutoff).map(r => `| ${r.label} | ${r.prompted_cutoff.n} | ${ci(r.prompted_cutoff.within_30d_baseline)} | ${ci(r.prompted_cutoff.within_30d_prompted)} | ${pct(r.prompted_cutoff.still_correct_share)} | ${pct(r.prompted_cutoff.guessed_after_simulated_cutoff_baseline)} → ${pct(r.prompted_cutoff.guessed_after_simulated_cutoff_prompted)} |`),
  '', '### After the reported cutoff (all filings, not a sample)',
  '| Model | n | Within 30 days | Guessed after the cutoff |', '|---|---|---|---|',
  ...results.map(r => `| ${r.label} | ${r.after_cutoff.n} | ${ci(r.after_cutoff.within_30d)} | ${ci(r.after_cutoff.guessed_after_cutoff_share)} |`),
];
await writeFile(new URL('./out/results.md', import.meta.url), md.join('\n') + '\n');
console.log(md.join('\n'));
