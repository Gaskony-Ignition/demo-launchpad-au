cd /path/to/demo-launchpad-au; . /tmp/lp-work/env.sh; W=/tmp/lp-work; rm -f dist/*; bash $W/build.sh
KEEP=1 LP_OUT=$W/try/b3 tests/run.sh standard dist install > $W/try-b3.txt 2>&1 || { echo "STOP: break gateway"; exit 1; }
rm -rf $W/pkg; mkdir -p $W/pkg/OEE $W/pkg/KPI; unzip -q dist/OEE.zip -d $W/pkg/OEE; unzip -q dist/KPI.zip -d $W/pkg/KPI
node $W/breaks.js v12 v13 v9; docker compose -f testbed/docker-compose.yml down -v >/dev/null 2>&1
echo "$(date +%T) matrix at $(git rev-parse HEAD), changed files: $(git status --porcelain | wc -l)"
bash $W/all.sh || exit 1
bash $W/build.sh >/dev/null
h=$(date +%H); until [ $(date +%H) != $h ]; do sleep 1; done
: > $W/midnight.log; echo "$(date +%T) ROUND"; bash $W/midnight.sh > $W/midnight.log 2>&1; cat $W/midnight.log; echo FINISH3 END
