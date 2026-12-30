import json,glob,re,collections,sys
for th in sys.argv[1:] or ['light','light-warm','light-cool','dark','dark-warm','dark-cool']:
  c=collections.Counter()
  for p in('OEE','KPI'):
    try:d=json.load(open(f'ax-{th}-{p}.json'))
    except Exception as e: print(th,p,'none');continue
    for r in d['results']:
      for x in r['findings']: c[(p,x['check'],x['rule'],x['detail'][:60] if x['rule']!='x' else '',r['route'],x['target'][-70:] )]+=1
  g=collections.defaultdict(list)
  for (p,ch,ru,de,ro,ta),n in c.items(): g[(p,ru,re.sub(r'\(.*','',de))].append((ro,ta,n))
  print('##',th)
  for k,v in sorted(g.items(),key=lambda x:-len(x[1])): print(' ',sum(n for *_,n in v),k,v[0][:2],sorted({a for a,_,_ in v}))
