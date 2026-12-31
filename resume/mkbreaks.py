import json,re,os
L=[json.loads(l) for l in open('/tmp/lp-work/breaks.jsonl')]
seen={}
for x in L:
    if x['bad']: seen[(x['suite'],x['only'])]=x
def clean(s): return re.sub(r'\x1b\[\d+m','',s).replace('/tmp/lp-work/','').rstrip()
def fails(out):
    r=[];on=False
    for l in out:
        l=clean(l)
        if l.startswith('FAIL'): on=True; r.append(l)
        elif l.startswith('ok'): on=False
        elif on and l.strip() and not re.search(r'waiting for|Call log|\.png|<html>|<head>|<meta|<title>',l): r.append(l)
    return r[:90]
o=["# Breaks","","Each new or changed test, shown to fail when the thing it checks is broken. The break was put into the installed","project on a throwaway gateway (or into the zips, for the install and rollover suites), the test run, and the good","files put back.",""]
for suite in ('install','setup','oee','kpi','dashboard','screens','rollover'):
    o+=[f"## tests/{suite}.js",""]
    for (s,only),x in seen.items():
        if s!=suite: continue
        o+=[f"**{x['why'][0].upper()+x['why'][1:]}**","","```"]+[l[:240] for l in fails(x['out'])]+["```",""]
    for title,f in EXTRA.get(suite,[]) if 'EXTRA' in globals() else []: pass
    for title,f,pat in {
     'install':[('Setup writes the stock roster on every line, over an upgrade','/tmp/lp-work/bk-roster.txt',None),('Setup seeds the OEE history again, over an upgrade','/tmp/lp-work/bk-history.txt',None),('KPI samples older than 23 hours are lost in an upgrade','/tmp/lp-work/bk-samples.txt',None),('An undeclared file in a view folder; no signing; the hourly chart no longer looks for its tag again','/tmp/lp-work/bz-fresh1.txt',None),('Any connection of the project\'s name is taken for its own','/tmp/lp-work/bz-fresh2.txt',None),('Another global-props in the KPI zip; Setup does not ask for the restart','/tmp/lp-work/bz-up.txt',None)],
     'setup':[('The restart is asked for once, not until it is done','/tmp/lp-work/bk-restart1.txt',None),('The restart is asked for once: the next Setup and Check','/tmp/lp-work/bk-restart.txt',None),('Seeded history of the month before has nowhere to go (on a clock at 00:xx on the 1st)','/tmp/lp-work/try-m0.txt',None),('A seeded tag stays as young as the install','/tmp/lp-work/bk-created.txt',None),('The Edge store loses yesterday when it is seeded','/tmp/lp-work/bk-seed.txt',None),('The tag provider\'s signature removed','/tmp/lp-work/brk-scan.txt',None)],
     'kpi':[('The header waits for a message from the page','/tmp/lp-work/brk-header-kpi.txt',None),('Trending is saved with a history provider Edge does not have','/tmp/lp-work/bk-trending.txt',None),('Point OPC to PDS rewrites type definitions as well','/tmp/lp-work/brk-types.txt',None)],
     'oee':[('The header waits for a message from the page','/tmp/lp-work/brk-header-oee.txt',None),("The timer script keeps the rate it read, over the one just set","/tmp/lp-work/brk-timer.txt",None),('The rate set again after it was edited uses the figures it had when it was chosen','/tmp/lp-work/brk-setrate.txt',None),('The roster popup keeps the line the browser sent','/tmp/lp-work/brk-roster.txt',None)],
     'screens':[('US dates and 12-hour times in the date fields','/tmp/lp-work/brk-usdate.txt',None),('Dropdowns squashed to a circle','/tmp/lp-work/brk-dropdown.txt',None)],
     'rollover':[('The self-heal does not leave an interval alone in its first two minutes','/tmp/lp-work/bk-guard.txt',None),('Setup opens no row for the hour in progress','/tmp/lp-work/brk-before.txt',None),('The Edge store hands a dataset whole and decimal numbers in one column','/tmp/lp-work/brk-mixed.txt',None),("The shift in progress is opened by the schedule, at the minute Setup wrote it","/tmp/lp-work/brk-shift.txt",None),('The purge keeps 400 days, the self-heal does nothing, a shift\'s end is not recorded, an hour\'s end raises an error','/tmp/lp-work/bz-roll.txt',None)]}.get(suite,[]):
        if os.path.exists(f):
            r=fails(open(f).read().split('\n'))
            t=[];on=False
            for l in open(f).read().split('\n'):
                l=clean(l)
                if l.startswith('FAIL') and l!='FAILED': on=True;t.append(l[:240])
                elif l.startswith('ok') or l=='FAILED' or l.startswith('logs'): on=False
                elif on and l.strip() and not re.search(r'waiting for|Call log|\.png|passed$',l): t.append(l[:240])
            o+=[f"**{title}**","","```"]+t+["```",""]
os.makedirs('/path/to/demo-launchpad-au/gate',exist_ok=True)
open('/tmp/lp-work/breaks.md','w').write('\n'.join(o))
print(len(seen))
