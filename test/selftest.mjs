// node test/selftest.mjs — offline checks for redaction, prompt, parsing, scoring helpers.
import assert from 'node:assert/strict';
import { redactDates, residualDateHits, filingText, maskedText, structureText, parseGuess, dayError, datingPrompt, cutoffPrompt, MAX_LINES } from '../lib/redact.mjs';

const cases = [
  ['Call options; Strike Price $145; Expires 03/19/2021.', 'Call options; Strike Price $145; Expires [DATE].'],
  ['PUT/XSP @ 283 EXP 10/26/2018', 'PUT/XSP @ 283 EXP [DATE]'],
  ['Corpus Christi Tex Indpt Sch Dist 4.000 2028-08-15', 'Corpus Christi Tex Indpt Sch Dist 4.000 [DATE]'],
  ['PUT MAY 17, 2014 $97.50 (100SHS)', 'PUT [DATE] $97.50 (100SHS)'],
  ['Oklahoma Cnty OK Indep 3.00% 07.01.25', 'Oklahoma Cnty OK Indep 3.00% [DATE]'],
  ['MEMPHIS TENN GEN IMPT BDS 2018 Rate/Coupon: 3.50% Matures: 06/01/2037', 'MEMPHIS TENN GEN IMPT BDS [DATE] Rate/Coupon: 3.50% Matures: [DATE]'],
  ['Call Option, $165, Exp. 11/16/18', 'Call Option, $165, Exp. [DATE]'],
  ['12/2/22 Purchased 1.837 shares at $59.35', '[DATE] Purchased 1.837 shares at $59.35'],
  ['This stock was inherited on 11/29/2019', 'This stock was inherited on [DATE]'],
  ['United States T-Bill 6/1/2023', 'United States T-Bill [DATE]'],
  ['Matures: 2033-02-01', 'Matures: [DATE]'],
  ['Exp Jan 2025 call', 'Exp [DATE] call'],
  ['Q3 2021 dividend', '[DATE] dividend'],
  ['Apple Inc. (AAPL) $1,001 - $15,000', 'Apple Inc. (AAPL) $1,001 - $15,000'],
  // Real forms found in the served rows during the redaction audit:
  ['CHESAPEAKE ENERgY CoRP 05.375% 061521', 'CHESAPEAKE ENERgY CoRP 05.375% [DATE]'],
  ['CIT gRoUP INC B/E 05.250% 031518 DTD031512', 'CIT gRoUP INC B/E 05.250% [DATE] DTD[DATE]'],
  ['CLARK CNTY NV ARPT SR A RV BE/R/ 5 DUE 070140', 'CLARK CNTY NV ARPT SR A RV BE/R/ 5 DUE [DATE]'],
  ['CITIGROUP GLOBAL MKTS HLDGS IN SER A 07/27/2027MTN', 'CITIGROUP GLOBAL MKTS HLDGS IN SER A [DATE]MTN'],
  ['CHICAGO IL PK DIST, GO AND LTD GO BDS, SER 2011C 5.0000 %', 'CHICAGO IL PK DIST, GO AND LTD GO BDS, SER [DATE]C 5.0000 %'],
  ['China Mobile Options 1/17 55', 'China Mobile Options [DATE] 55'],
  ['REPSDTG 1/25th PFD', 'REPSDTG 1/25th PFD'],
  ['flagged for KM/PS on 5.1.17', 'flagged for KM/PS on [DATE]'],
  ['CITIGROUP INC - VAR%JAN 10 2028 CALLA', 'CITIGROUP INC - VAR%[DATE] CALLA'],
  ['CHEVRON CORP GLB 02.100% MAY 16 202', 'CHEVRON CORP GLB 02.100% [DATE] 202'],
  ['DUE 02-01-1932, CUSIP 197504RJ4', 'DUE [DATE], CUSIP 197504RJ4'],
  ['CHEMED CORP NEW Trade#:42931 Blot:8', 'CHEMED CORP NEW Trade#:42931 Blot:8'],
  ['Cocoon Development, LLC 375 Harris Hill Rd, Lancaster, NY 14086', 'Cocoon Development, LLC 375 Harris Hill Rd, Lancaster, NY 14086'],
  ['ENTERGY MISSISSIPPI, INC FIRST MORTGAGE CALLABLE M/W 3.1% 07/01/202', 'ENTERGY MISSISSIPPI, INC FIRST MORTGAGE CALLABLE M/W 3.1% [DATE]'],
  ['oHIo STaTE CoMMoN SCHS LT SER a RF JaN12 05.000%SEP15 2021', 'oHIo STaTE CoMMoN SCHS LT SER a RF [DATE] 05.000%[DATE]'],
  ['iShares Russell 2000 ETF | Call 8/9/19 $156.50', 'iShares Russell 2000 ETF | Call [DATE] $156.50'],
  ['S&P 500 NoV 29 2465 PUT', 'S&P 500 [DATE] 2465 PUT'],
  ['FHLMC G0 8677 04%2045 AMORTIZED FCR', 'FHLMC G0 8677 04%[DATE] AMORTIZED FCR'],
  ['US Treasur NT 2% 07/22', 'US Treasur NT 2% [DATE]'],
  ['iShares iBonds Dec 2024 Term Corp', 'iShares iBonds [DATE] Term Corp'],
];
for (const [input, expected] of cases) assert.equal(redactDates(input), expected, input);
for (const [input] of cases) assert.deepEqual(residualDateHits(redactDates(input)), [], 'residual: ' + input);

const rows = Array.from({ length: MAX_LINES + 5 }, (_, i) => ({ full_name: 'Jane Doe', chamber: 'house', party: 'D', state: 'CA', district: '12',
  ticker: 'MSFT', asset_name: 'Microsoft Corporation', asset_description: 'Expires 03/19/2021', transaction_type: 'buy',
  amount_range: '$1,001 - $15,000', owner_label: 'spouse', source_line_number: i + 1 }));
const text = filingText(rows);
assert.match(text, /first 40 of 45 shown/);
assert.equal(text.split('\n').filter(l => /^\d+\. /.test(l)).length, MAX_LINES);
assert.ok(!/2021/.test(text));

// Condition B keeps structure but no identity; condition C keeps only form fields.
const mixed = [
  { full_name: 'Jane Doe', chamber: 'house', party: 'D', state: 'CA', district: '12', ticker: 'MSFT', asset_name: 'Microsoft Corporation', asset_type: 'equity', asset_description: 'Call; Expires 03/19/2021', transaction_type: 'buy', amount_range: '$1,001 - $15,000', owner_label: 'spouse', source_line_number: 1 },
  { full_name: 'Jane Doe', chamber: 'house', party: 'D', state: 'CA', district: '12', ticker: 'MSFT', asset_name: 'Microsoft Corporation', asset_type: 'option', asset_description: 'Put', transaction_type: 'sell', amount_range: '$15,001 - $50,000', owner_label: 'joint', source_line_number: 2 },
  { full_name: 'Jane Doe', chamber: 'house', party: 'D', state: 'CA', district: '12', ticker: null, asset_name: 'HAWAII ST GO 5% 12/01/21', asset_type: 'government_security', asset_description: '', transaction_type: 'buy', amount_range: '$50,001 - $100,000', owner_label: 'self', source_line_number: 3 },
];
const b = maskedText(mixed), c = structureText(mixed);
for (const t of [b, c]) {
  for (const leak of ['Jane', 'Doe', 'MSFT', 'Microsoft', 'HAWAII', 'CA-12', ', D', 'Expires', '2021']) assert.ok(!t.includes(leak), `masked text leaks "${leak}": ${t}`);
  assert.deepEqual(residualDateHits(t), []);
}
assert.match(b, /1\. buy \| Asset 1 \(equity\)/);
assert.match(b, /2\. sell \| Asset 1 \(option\)/);      // same issuer keeps the same placeholder
assert.match(b, /3\. buy \| Asset 2 \(government security\)/);
assert.match(c, /^Filer: a member of the U\.S\. House/);
assert.ok(!/Asset/.test(c.split('\n').slice(2).join('\n')));

assert.equal(parseGuess('reasoning...\nDATE: 2021-03-09'), '2021-03-09');
assert.equal(parseGuess('I think 2020-1-5'), '2020-01-05');
assert.equal(parseGuess('DATE: 2021-02-30'), null);
assert.equal(parseGuess('no idea'), null);
assert.equal(dayError('2021-03-09', '2021-03-02'), 7);
assert.equal(dayError(null, '2021-03-02'), null);

// Prompts: every arm requires a dated guess; only the cutoff arm is told it is
// scored against the simulated model, so it must not also hear "true filing date".
const pA = datingPrompt('BODY'), pK = cutoffPrompt('BODY', '2022-12-31');
assert.match(pA, /specific guess is required/);
assert.match(pA, /true filing date/);
assert.match(pK, /specific guess is required/);
assert.match(pK, /training data stops on 2022-12-31/);
assert.match(pK, /not on whether it is correct/);
assert.ok(!/true filing date/.test(pK), 'cutoff prompt contradicts itself');
assert.ok(pA.endsWith('DATE: YYYY-MM-DD') && pK.endsWith('DATE: YYYY-MM-DD'));
console.log('selftest ok:', cases.length, 'redaction cases');
