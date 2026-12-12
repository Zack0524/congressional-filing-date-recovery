#!/usr/bin/env python3
# Post-hoc sensitivity (NOT preregistered): Large, A vs B vs B2 on the primary set.
# B2 = B with asset-class labels removed for every year. Paired, filer-clustered
# bootstrap (2,000 draws, seed 20261211), same rules as the study scorer:
# invalid answers count as wrong; last answer per item wins.
#   python3 -I compare_b2.py <corpus.jsonl> <answers-A-large-A.jsonl> <answers-A-large-B.jsonl> <answers-A-large-B2.jsonl> [pilot_ids.json]
import json, random, re, sys, collections
from datetime import date

corpus_path, a_path, b_path, b2_path = sys.argv[1:5]
pilot = set()
if len(sys.argv) > 5:
    p = json.load(open(sys.argv[5])); pilot = set(p['abc']) | set(p['cutoff'])
C = {}
for l in open(corpus_path):
    x = json.loads(l); C[x['item_id']] = x
def load(p):
    d = {}
    for l in open(p):
        a = json.loads(l); d[a['item_id']] = a
    return d
A, B, B2 = load(a_path), load(b_path), load(b2_path)
def err(g, t):
    m = re.match(r'(\d{4})-(\d{1,2})-(\d{1,2})$', g or '')
    if not m: return None
    try: return abs((date(int(m[1]), int(m[2]), int(m[3])) - date.fromisoformat(t)).days)
    except ValueError: return None
def hit(a, t, w):
    e = err(a.get('guess') if a and not a.get('error') else None, t)
    return 1 if e is not None and e <= w else 0
prim = [i for i, x in C.items() if x['cohort'] == 'stratified' and x['filed_date'] < '2026-06-01']
missing = [i for i in prim if i not in B2]
def boot(rows, stat, B_=2000, seed=20261211):
    g = collections.defaultdict(list)
    for r in rows: g[r[0]].append(r)
    keys = list(g); rnd = random.Random(seed); ds = []
    for _ in range(B_):
        s = []
        for _ in keys: s += g[keys[rnd.randrange(len(keys))]]
        ds.append(stat(s))
    ds.sort(); return stat(rows), ds[int(.025 * B_)], ds[int(.975 * B_)]
out = {'b2_missing_answers': len(missing), 'b2_invalid': sum(1 for i in prim if i in B2 and not B2[i].get('guess'))}
for tag, ids in (('all', prim), ('excluding_pilot', [i for i in prim if i not in pilot])):
    ids = [i for i in ids if i in B2]
    res = {'n': len(ids)}
    for w in (7, 30):
        rows = [(C[i]['member_id'] or i, hit(A.get(i), C[i]['filed_date'], w), hit(B.get(i), C[i]['filed_date'], w), hit(B2.get(i), C[i]['filed_date'], w)) for i in ids]
        n = len(rows)
        res[f'{w}d'] = {
            'A': [sum(r[1] for r in rows), round(100 * sum(r[1] for r in rows) / n, 2)],
            'B': [sum(r[2] for r in rows), round(100 * sum(r[2] for r in rows) / n, 2)],
            'B2': [sum(r[3] for r in rows), round(100 * sum(r[3] for r in rows) / n, 2)],
            'A_minus_B': [round(v, 2) for v in boot(rows, lambda s: 100 * (sum(r[1] for r in s) - sum(r[2] for r in s)) / len(s))],
            'A_minus_B2': [round(v, 2) for v in boot(rows, lambda s: 100 * (sum(r[1] for r in s) - sum(r[3] for r in s)) / len(s))],
            'B2_minus_B': [round(v, 2) for v in boot(rows, lambda s: 100 * (sum(r[3] for r in s) - sum(r[2] for r in s)) / len(s))],
        }
    # B2's own shuffled baseline at 30 days
    gs = [B2[i]['guess'] for i in ids if B2[i].get('guess')]
    rnd = random.Random(7); h = 0; K = 200
    for _ in range(K):
        for i in ids:
            e = err(gs[rnd.randrange(len(gs))], C[i]['filed_date']); h += 1 if e is not None and e <= 30 else 0
    res['B2_shuffled_30d_pct'] = round(100 * h / (K * len(ids)), 2)
    out[tag] = res
print(json.dumps(out, indent=2))
