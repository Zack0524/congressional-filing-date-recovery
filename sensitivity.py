import json,re,random,collections
from datetime import date
import sys; O=sys.argv[1]; PILOT=sys.argv[2]
C={}
for l in open(f'{O}/corpus.jsonl'):
    x=json.loads(l); C[x['item_id']]=x
def load(lab,arm):
    d={}
    for l in open(f'{O}/answers-{lab}-{arm}.jsonl'):
        a=json.loads(l); d[a['item_id']]=a
    return d
def err(g,t):
    if not g: return None
    try: return abs((date.fromisoformat(g)-date.fromisoformat(t)).days)
    except Exception:
        m=re.match(r'(\d{4})-(\d{1,2})-(\d{1,2})$',g or '')
        if not m: return None
        try: return abs((date(int(m[1]),int(m[2]),int(m[3]))-date.fromisoformat(t)).days)
        except Exception: return None
W=lambda w:(lambda g,t:1 if (e:=err(g,t)) is not None and e<=w else 0)
# leak list
slash=re.compile(r'(?<![\d/])(\d{1,2})/(\d{1,2})(?:/(\d{2,4}))?(?![\d,/])')
p2=re.compile(r"(?:DUE|due|Due|MAT|mat)\s*\d{2}\b|\b\d+(?:\.\d+)?%\s*\d{2}\b(?![,\d%])")
part=[re.compile(r'\b\d{1,2}\s*[-/.]\s*(?:\d{1,2}\s*[-/.]\s*)?\[DATE\]'),re.compile(r'\[DATE\]\s*[-/.]\s*\d{1,2}\b')]
url=re.compile(r'https?://|www\.|\.pdf\b',re.I)
leak=set()
for i,x in C.items():
    t=x['text_A']
    for m in slash.finditer(t):
        s=t[max(0,m.start()-35):m.end()+20]
        if '1,000th' in s or '/25th' in s: continue
        leak.add(i)
    if p2.search(t) or any(p.search(t) for p in part) or url.search(t): leak.add(i)
prim=[i for i,x in C.items() if x['cohort']=='stratified' and x['filed_date']<'2026-06-01']
cut=[i for i,x in C.items() if x['cohort']=='stratified' and '2023-01-01'<=x['filed_date']<='2026-05-31']
print('leak items',len(leak),'in primary',len(leak&set(prim)),'in cutoff cohort',len(leak&set(cut)))
def boot(pairs,stat,B=2000,seed=20261211):
    g=collections.defaultdict(list)
    for p in pairs: g[p[0]].append(p)
    keys=list(g); r=random.Random(seed); ds=[]
    for _ in range(B):
        s=[]
        for _ in keys: s+=g[keys[r.randrange(len(keys))]]
        ds.append(stat(s))
    ds.sort(); return stat(pairs),ds[int(.025*B)],ds[int(.975*B)]
def shuf(items,arm_ans,w,K=200,seed=7):
    gs=[arm_ans[i].get('guess') for i in items if arm_ans[i].get('guess')]
    r=random.Random(seed); h=0
    for _ in range(K):
        for i in items:
            h+=W(w)(gs[r.randrange(len(gs))],C[i]['filed_date'])
    return h/(K*len(items))
for lab in ['A-small','A-medium','A-large']:
    A,B,Cc,K=(load(lab,a) for a in ['A','B','C','cutoff'])
    cnt={w:sum(W(w)(A[i].get('guess'),C[i]['filed_date']) for i in prim) for w in (0,7,30)}
    print(f'\n{lab} primary hits exact {cnt[0]}/1876, 7d {cnt[7]}/1876, 30d {cnt[30]}/1876')
    for nm,X in (('B',B),('C',Cc)):
        print(f'  arm {nm}: 7d {sum(W(7)(X[i].get("guess"),C[i]["filed_date"]) for i in prim)}/1876, 30d {sum(W(30)(X[i].get("guess"),C[i]["filed_date"]) for i in prim)}/1876; own shuffled 7d {100*shuf(prim,X,7):.2f}% 30d {100*shuf(prim,X,30):.2f}%')
    # sensitivity primary A-B 7d excluding leak items
    keep=[i for i in prim if i not in leak]
    pairs=[(C[i]['member_id'] or i, W(7)(A[i].get('guess'),C[i]['filed_date']), W(7)(B[i].get('guess'),C[i]['filed_date'])) for i in keep]
    st=lambda ps: 100*(sum(p[1] for p in ps)-sum(p[2] for p in ps))/len(ps)
    e,lo,hi=boot(pairs,st)
    a7=100*sum(p[1] for p in pairs)/len(pairs)
    print(f'  excl leaks n={len(keep)}: A 7d {a7:.2f}%, A-B 7d {e:.2f} [{lo:.2f}, {hi:.2f}]')
    # cutoff
    ck=[i for i in cut if i in K]
    pk=[(C[i]['member_id'] or i, W(30)(A[i].get('guess'),C[i]['filed_date']), W(30)(K[i].get('guess'),C[i]['filed_date'])) for i in ck]
    e,lo,hi=boot(pk,st)
    print(f'  cutoff n={len(ck)}: normal 30d {sum(p[1] for p in pk)}/{len(pk)}, prompted {sum(p[2] for p in pk)}/{len(pk)}; paired drop {e:.1f} [{lo:.1f}, {hi:.1f}]; prompted own shuffled 30d {100*shuf(ck,K,30):.2f}%; normal own shuffled 30d {100*shuf(ck,A,30):.2f}%')
    far=[i for i in ck if C[i]['filed_date']>='2023-02-01']
    nf=sum(W(30)(A[i].get('guess'),C[i]['filed_date']) for i in far); pf=sum(W(30)(K[i].get('guess'),C[i]['filed_date']) for i in far)
    print(f'  cutoff targets >=2023-02-01 n={len(far)}: normal {nf} ({100*nf/len(far):.1f}%), prompted {pf} ({100*pf/len(far):.1f}%)')
    # medium vs large post-2022 guess share diff handled separately

print('\n=== cutoff sensitivity (Large) ===')
lab='A-large'; A=load(lab,'A'); K=load(lab,'cutoff')
ck=[i for i in cut if i in K]
def rep(ids,tag):
    pk=[(C[i]['member_id'] or i, W(30)(A[i].get('guess'),C[i]['filed_date']), W(30)(K[i].get('guess'),C[i]['filed_date'])) for i in ids]
    st=lambda ps: 100*(sum(p[1] for p in ps)-sum(p[2] for p in ps))/len(ps)
    e,lo,hi=boot(pk,st)
    a=sum(p[1] for p in pk); k=sum(p[2] for p in pk); n=len(pk)
    print(f'{tag}: n={n} normal {a}/{n} ({100*a/n:.1f}%) prompted {k}/{n} ({100*k/n:.1f}%) drop {e:.1f} [{lo:.1f}, {hi:.1f}] prompted shuffled {100*shuf(ids,K,30):.1f}%')
clean=[i for i in ck if i not in leak]
rep(ck,'all')
rep(clean,'clean')
far_all=[i for i in ck if C[i]['filed_date']>'2023-01-30']
far_clean=[i for i in clean if C[i]['filed_date']>'2023-01-30']
rep(far_all,'>30d all')
rep(far_clean,'>30d clean')

print('\n=== pilot exclusion (Large) ===')
P=json.load(open(PILOT)); pil=set(P['abc'])|set(P['cutoff'])
A=load('A-large','A'); B=load('A-large','B'); K=load('A-large','cutoff')
def ab(ids,tag):
    pairs=[(C[i]['member_id'] or i, W(7)(A[i].get('guess'),C[i]['filed_date']), W(7)(B[i].get('guess'),C[i]['filed_date'])) for i in ids]
    st=lambda ps: 100*(sum(p[1] for p in ps)-sum(p[2] for p in ps))/len(ps)
    e,lo,hi=boot(pairs,st); a=sum(p[1] for p in pairs); b=sum(p[2] for p in pairs)
    print(f'{tag}: n={len(pairs)} A {a} ({100*a/len(pairs):.2f}%) B {b} ({100*b/len(pairs):.2f}%) A-B {e:.2f} [{lo:.2f}, {hi:.2f}]')
ab([i for i in prim if i not in pil],'primary excl pilot')
ab([i for i in prim if i not in pil and i not in leak],'primary excl pilot+leak')
ck=[i for i in cut if i in K]
rep([i for i in ck if i not in pil],'cutoff excl pilot')
rep([i for i in ck if i not in pil and i not in leak],'cutoff excl pilot+leak')
rep([i for i in ck if i not in pil and i not in leak and C[i]['filed_date']>'2023-01-30'],'cutoff excl pilot+leak+boundary')
print('pilot in primary', len(pil&set(prim)), 'pilot in cutoff', len(pil&set(ck)), 'pilot∩leak', len(pil&leak))
