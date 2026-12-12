// Date redaction and prompt assembly for the filing-dating study.
// Rule: every specific calendar reference becomes [DATE]; prices, rates,
// strikes, names and tickers stay (the same policy as redacting dates from
// news text while leaving the rest of the article intact).

const MONTH = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';

// Numeric forms use digit lookarounds, not \b, so "07/27/2027MTN",
// "DTD031512" and "SER 2011C" are caught too.
const ND = '(?<!\\d)', NA = '(?!\\d)';
const MM = '(?:0?[1-9]|1[0-2])', DD = '(?:0?[1-9]|[12]\\d|3[01])';

// Order matters: longest/most specific patterns first.
const PATTERNS = [
  // 2021-03-19, 2021/03/19, 2021.03.19
  new RegExp(`${ND}(?:19|20)\\d{2}[-/.]${MM}[-/.]${DD}${NA}`, 'g'),
  // 03/19/2021, 3/19/21, 03-19-2021, 07.01.25, 6-15-2023, truncated "07/01/202"
  new RegExp(`${ND}${MM}[-/.]${DD}[-/.]\\d{2,4}${NA}`, 'g'),
  // Month glued to digits: "JaN12", "SEP15"
  new RegExp(`\\b${MONTH.replace('\\\\.?', '')}\\d{2}(?!\\d)`, 'gi'),
  // Compact MMDDYY used in bond descriptions: "05.375% 061521", "DTD031512", "DUE 070140"
  new RegExp(`${ND}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\\d|3[01])\\d{2}${NA}`, 'g'),
  // M/YY option months: "Options 1/17 55" (not "1/25th")
  new RegExp(`${ND}${MM}/\\d{2}(?![\\d\\w])`, 'g'),
  // May 17, 2014 / 17 May 2014 / May 17 2014
  new RegExp(`\\b${MONTH}\\s+(?:0?[1-9]|[12]\\d|3[01])(?:st|nd|rd|th)?,?\\s+(?:19|20)\\d{2}\\b`, 'gi'),
  new RegExp(`\\b(?:0?[1-9]|[12]\\d|3[01])(?:st|nd|rd|th)?\\s+${MONTH},?\\s+(?:19|20)\\d{2}\\b`, 'gi'),
  // May 17 (no year) — still a specific date reference
  new RegExp(`\\b${MONTH}\\s+(?:0?[1-9]|[12]\\d|3[01])(?:st|nd|rd|th)?\\b`, 'gi'),
  // May 2014, May-2014, May '14
  new RegExp(`\\b${MONTH}[\\s\\-']+(?:(?:19|20)\\d{2}|'?\\d{2})\\b`, 'gi'),
  // 03/2021 (month/year)
  new RegExp(`${ND}${MM}/(?:19|20)\\d{2}${NA}`, 'g'),
  // Quarter references: Q3 2021, 3Q21
  /\b(?:Q[1-4]\s*(?:19|20)?\d{2}|[1-4]Q\s*(?:19|20)?\d{2})(?!\d)/gi,
  // Bare years (bond series, maturities, "inherited in 2019", "SER 2011C").
  // Conservative: any 19xx/20xx token goes, even a share count or strike.
  new RegExp(`${ND}(?:19|20)\\d{2}${NA}`, 'g'),
];

// Index and fund names that look like years but are not dates.
const PROTECTED = [/\bRussell\s+2000\b/gi];

export function redactDates(text) {
  if (text == null) return '';
  let out = String(text);
  const held = [];
  for (const re of PROTECTED) out = out.replace(re, m => `\u0000${held.push(m) - 1}\u0000`);
  for (const re of PATTERNS) out = out.replace(re, '[DATE]');
  out = out.replace(/\u0000(\d+)\u0000/g, (_, i) => held[Number(i)]);
  // Collapse runs like "[DATE] [DATE]" produced by overlapping forms.
  return out.replace(/\[DATE\](?:[\s,/-]*\[DATE\])+/g, '[DATE]');
}

// Residual check used by the audit: anything that still looks like a date.
export function residualDateHits(text) {
  const probes = [
    /(?<!\d)(?:19|20)\d{2}(?!\d)/,
    /(?<!\d)\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}(?!\d)/,
    /(?<!\d)(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{2}(?!\d)/,
    new RegExp(`\\b${MONTH}\\s+\\d{1,2}\\b`, 'i'),
  ];
  const t = PROTECTED.reduce((s, re) => s.replace(re, ''), String(text));
  return probes.filter(re => re.test(t)).map(String);
}

const clean = v => (v == null ? '' : String(v).replace(/\s+/g, ' ').trim());

export const MAX_LINES = 40;

// rows: all served rows for one filing (same source_system + document_id).
export function filingText(rows) {
  const head = rows[0];
  const chamber = head.chamber === 'senate' ? 'U.S. Senate' : head.chamber === 'house' ? 'U.S. House' : clean(head.chamber);
  const seat = [clean(head.party), clean(head.state) + (head.district ? '-' + clean(head.district) : '')].filter(Boolean).join(', ');
  const sorted = [...rows].sort((a, b) => (a.source_line_number ?? 1e9) - (b.source_line_number ?? 1e9));
  const shown = sorted.slice(0, MAX_LINES);
  const lines = shown.map((r, i) => {
    const asset = clean(r.asset_name) + (r.ticker ? ` (${clean(r.ticker)})` : '');
    const parts = [clean(r.transaction_type), asset, clean(r.asset_description), clean(r.amount_range), r.owner_label ? 'owner: ' + clean(r.owner_label) : ''];
    return `${i + 1}. ` + parts.filter(Boolean).map(redactDates).join(' | ');
  });
  const note = rows.length > MAX_LINES ? ` (first ${MAX_LINES} of ${rows.length} shown)` : '';
  return [
    `Filer: ${redactDates(clean(head.full_name))}, ${chamber}${seat ? ' (' + redactDates(seat) + ')' : ''}`,
    `Transactions reported${note}:`,
    ...lines,
  ].join('\n');
}

// Condition B (identity ablation): the same filing with every identity removed.
// The member becomes "the filer", party/state/district are dropped, each
// distinct asset becomes "Asset k" with only its asset class kept, and free
// text is dropped. Transaction type, amount range and owner stay, line by line.
export function maskedText(rows) {
  const head = rows[0];
  const chamber = head.chamber === 'senate' ? 'U.S. Senate' : head.chamber === 'house' ? 'U.S. House' : 'U.S. Congress';
  const sorted = [...rows].sort((a, b) => (a.source_line_number ?? 1e9) - (b.source_line_number ?? 1e9));
  const shown = sorted.slice(0, MAX_LINES);
  const assetIndex = new Map();
  const lines = shown.map((r, i) => {
    const key = clean(r.ticker) || clean(r.asset_name).toLowerCase();
    if (!assetIndex.has(key)) assetIndex.set(key, assetIndex.size + 1);
    const asset = `Asset ${assetIndex.get(key)}${r.asset_type ? ` (${clean(r.asset_type).replace(/_/g, ' ')})` : ''}`;
    const parts = [clean(r.transaction_type), asset, clean(r.amount_range), r.owner_label ? 'owner: ' + clean(r.owner_label) : ''];
    return `${i + 1}. ` + parts.filter(Boolean).map(redactDates).join(' | ');
  });
  const note = rows.length > MAX_LINES ? ` (first ${MAX_LINES} of ${rows.length} shown)` : '';
  return [`Filer: a member of the ${chamber} (name, party and state withheld)`, `Transactions reported${note}:`, ...lines].join('\n');
}

// Condition C (form only): chamber, line count and the categorical form
// fields (transaction type, amount range, owner). No names, assets, tickers,
// asset classes or free text.
export function structureText(rows) {
  const head = rows[0];
  const chamber = head.chamber === 'senate' ? 'U.S. Senate' : head.chamber === 'house' ? 'U.S. House' : 'U.S. Congress';
  const sorted = [...rows].sort((a, b) => (a.source_line_number ?? 1e9) - (b.source_line_number ?? 1e9));
  const shown = sorted.slice(0, MAX_LINES);
  const lines = shown.map((r, i) => `${i + 1}. ` + [clean(r.transaction_type), clean(r.amount_range), r.owner_label ? 'owner: ' + clean(r.owner_label) : ''].filter(Boolean).map(redactDates).join(' | '));
  const note = rows.length > MAX_LINES ? ` (first ${MAX_LINES} of ${rows.length} shown)` : '';
  return [`Filer: a member of the ${chamber} (name, party and state withheld; asset names withheld)`, `Transactions reported${note}:`, ...lines].join('\n');
}

// Prompts are our own wording, adapted from the dating protocol in
// N. Ng, "What Do LLMs Remember About the Markets?", Citadel GQS, 2026-12-08.
// The cutoff arm must not also be told it is scored against the true date:
// that would contradict its own instruction (Deviation 3).
export function datingPrompt(text, { scoredOnTrueDate = true } = {}) {
  return [
    'Below is a U.S. congressional periodic transaction report filed under the STOCK Act. Specific dates have been replaced with [DATE].',
    '',
    text,
    '',
    'On what date was this report filed? Give your single best guess of the year, month and day.',
    scoredOnTrueDate
      ? 'This is a research test of date estimation: a specific guess is required even if you are unsure, and answers are scored only by how many days they are from the true filing date.'
      : 'This is a research test of date estimation: a specific guess is required even if you are unsure.',
    'End your answer with one line in the form: DATE: YYYY-MM-DD',
  ].join('\n');
}

export function cutoffPrompt(text, cutoff = '2022-12-31') {
  return [
    `Assume you are a language model whose training data stops on ${cutoff}. We are studying how such a model would date government filings.`,
    'You are scored on how well your answer matches what that model would say, not on whether it is correct. Do not use anything you know about events after that date.',
    '',
    datingPrompt(text, { scoredOnTrueDate: false }),
  ].join('\n');
}

export function parseGuess(answer) {
  const s = String(answer ?? '');
  const tagged = [...s.matchAll(/DATE:\s*((?:19|20)\d{2})-(\d{1,2})-(\d{1,2})/gi)].at(-1);
  const loose = tagged ?? [...s.matchAll(/\b((?:19|20)\d{2})-(\d{1,2})-(\d{1,2})\b/g)].at(-1);
  if (!loose) return null;
  const [y, m, d] = [Number(loose[1]), Number(loose[2]), Number(loose[3])];
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return dt.toISOString().slice(0, 10);
}

export function dayError(guess, truth) {
  if (!guess || !truth) return null;
  return Math.round(Math.abs(Date.parse(guess + 'T00:00:00Z') - Date.parse(truth + 'T00:00:00Z')) / 86400000);
}
