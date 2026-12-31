# mkzips.py <name>: the current dist zips with one thing broken, in bz/<name>/
import sys,os,shutil,zipfile,re
name=sys.argv[1]; S='ignition/script-python/launchpad/'
def sub(a,b):
    def f(s):
        assert a in s,a
        return s.replace(a,b)
    return f
SETUP=S+'setup/code.py'
B={
 'created':{('KPI',S+'init/code.py'):sub('SET created = ? WHERE id = ? AND created > ? AND','SET created = ? WHERE id = ? AND created > ? AND 1 = 0 AND')},
 'samples':{('KPI',SETUP):sub('def _initTables():\n','def _initTables():\n\tfor row in system.db.runQuery("SELECT pname FROM sqlth_partitions", database="KPI"):\n\t\tsystem.db.runUpdateQuery("DELETE FROM %s WHERE t_stamp < %d" % (row[0], system.date.addHours(system.date.now(), -23).getTime()), database="KPI")\n')},
 'seed':{('OEE',S+'store/code.py'):sub('swap the rebuilt OEE store into place")\n','swap the rebuilt OEE store into place")\n\tFile(live, "hour/%s.json" % system.date.format(system.date.addDays(system.date.now(), -1), "yyyy-MM-dd")).delete()\n')},
 'roster':{('OEE',SETUP):sub('launchpad.oee.setupShifts(launchpad.oee.neverRostered())','launchpad.oee.setupShifts()')},
 'history':{(p,SETUP):sub('if existing and drawableHistory():','if False:') for p in ('OEE','KPI')},
 'restart':{(p,SETUP):sub('return System.getProperty("launchpad.restart") or ""','return System.getProperties().remove("launchpad.restart") or ""') for p in ('OEE','KPI')},
 'guard':{('OEE',S+'oee/code.py'):sub('system.date.secondsBetween(boundary, now) < 120:','False:')},
 'trending':{('KPI','com.inductiveautomation.perspective/views/Launchpad/Kpi/Views/Trending/view.json'):sub('            "unitOfTime": 90,','            "tagBrowserStartPath": "histprov:launchpad:/drv:gateway:launchpad:/tag:kpi",\n            "unitOfTime": 90,')},
}
out=f'/tmp/lp-work/bz/{name}'; shutil.rmtree(out,ignore_errors=True); os.makedirs(out)
for z in ('OEE','KPI','OEE_Edge','KPI_Edge'):
    src=zipfile.ZipFile(f'/tmp/lp-work/devdist/{z}.zip')
    with zipfile.ZipFile(f'{out}/{z}.zip','w',zipfile.ZIP_DEFLATED) as o:
        for n in src.namelist():
            d=src.read(n); f=B[name].get((z.split('_')[0],n))
            if f: d=f(d.decode()).encode(); print('broken',z,n)
            o.writestr(n,d)
