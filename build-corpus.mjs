#!/usr/bin/env node
// Builds out/corpus.jsonl from sample.sql. Read-only: the session is opened
// with default_transaction_read_only=on. Never prints the connection string.
//
//   VERIDION_DB_URL=... NODE_EXTRA_CA_CERTS=./supabase-root-ca.pem node build-corpus.mjs
//
// Each item carries three model inputs (A: dates redacted, B: identities also
// masked, C: form fields only) plus labels and evidence kept OUT of every prompt
// (document id, receipt URL, member id, first-observed time).
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { filingText, maskedText, structureText, datingPrompt, residualDateHits, MAX_LINES } from './lib/redact.mjs';

const sha = s => createHash('sha256').update(s).digest('hex');
const url = process.env.VERIDION_DB_URL;
if (!url) { console.error('Set VERIDION_DB_URL (read-only use).'); process.exit(2); }

const { default: pg } = await import('pg');
// TLS is set explicitly below (verified against the pinned CA), so any sslmode
// query parameter in the URL is dropped rather than allowed to override it.
let connectionString;
try { const u = new URL(url); u.search = ''; connectionString = u.toString(); } catch { console.error('VERIDION_DB_URL is not a valid URL.'); process.exit(2); }
const client = new pg.Client({
  connectionString,
  ssl: { rejectUnauthorized: true },
  application_name: 'veridion_llm_memory_study',
});
await client.connect();
const sql = await readFile(new URL('./sample.sql', import.meta.url), 'utf8');
// Read-only and the time limit are set inside the transaction itself, so they
// hold whether the connection is direct or goes through a transaction pooler
// (which ignores startup options).
let rows;
try {
  await client.query("BEGIN READ ONLY; SET LOCAL statement_timeout = '600s'");
  ({ rows } = await client.query(sql));
  await client.query('COMMIT');
} catch (e) {
  await client.query('ROLLBACK').catch(() => {});
  throw e;
} finally {
  await client.end();
}

const byDoc = new Map();
for (const r of rows) {
  const k = `${r.source_system}:${r.document_id}`;
  if (!byDoc.has(k)) byDoc.set(k, []);
  byDoc.get(k).push(r);
}

await mkdir(new URL('./out/', import.meta.url), { recursive: true });
const lines = [], leaks = [];
const counts = {};
for (const [key, docRows] of byDoc) {
  const head = docRows[0];
  const texts = { A: filingText(docRows), B: maskedText(docRows), C: structureText(docRows) };
  for (const [cond, t] of Object.entries(texts)) {
    const hits = residualDateHits(t);
    if (hits.length) leaks.push({ key, cond, hits });
  }
  const item = {
    item_id: sha(key + ':vtib-20261211').slice(0, 16),
    cohort: head.cohort,
    source_system: head.source_system,
    document_id: head.document_id,
    member_id: head.member_id ?? null,
    filed_date: head.filed_date,
    filed_year: Number(head.filed_date.slice(0, 4)),
    receipt_url: head.receipt_url,
    first_observed_at: docRows.map(r => r.first_observed_at).filter(Boolean).sort()[0] ?? null,
    n_lines: docRows.length,
    truncated: docRows.length > MAX_LINES,
    text_A: texts.A, text_B: texts.B, text_C: texts.C,
    prompt_sha256: { A: sha(datingPrompt(texts.A)), B: sha(datingPrompt(texts.B)), C: sha(datingPrompt(texts.C)) },
  };
  const c = `${item.cohort}:${item.source_system}`; counts[c] = (counts[c] ?? 0) + 1;
  lines.push(JSON.stringify(item));
}
const body = lines.join('\n') + '\n';
await writeFile(new URL('./out/corpus.jsonl', import.meta.url), body);
const manifest = {
  built_at: new Date().toISOString(),
  sample_sql_sha256: sha(sql),
  redact_module_sha256: sha(await readFile(new URL('./lib/redact.mjs', import.meta.url), 'utf8')),
  corpus_sha256: sha(body),
  items: lines.length,
  rows: rows.length,
  by_cohort_source: counts,
  max_lines_per_prompt: MAX_LINES,
  residual_date_leaks: leaks.length,
  residual_date_leak_examples: leaks.slice(0, 20),
};
await writeFile(new URL('./out/corpus.manifest.json', import.meta.url), JSON.stringify(manifest, null, 2) + '\n');
console.log(JSON.stringify({ items: manifest.items, rows: manifest.rows, by_cohort_source: counts, corpus_sha256: manifest.corpus_sha256, residual_date_leaks: leaks.length }));
if (leaks.length) console.error(`WARNING: ${leaks.length} inputs still contain date-like text. Inspect out/corpus.manifest.json before running models.`);
