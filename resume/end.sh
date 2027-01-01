# The end run at HEAD, two gateways at a time. Every finished step is skipped when it is started again. Stops at a failure.
W=/tmp/lp-work; bash $W/up.sh; cd /path/to/demo-launchpad-au; . $W/env.sh; sha=$(git rev-parse --short HEAD); G=$W/end-$sha; mkdir -p $G
[ -z "$(git status --porcelain)" ] || { echo "STOP: changed files"; exit 1; }
say(){ echo "$(date +%T) $*"; }
mark(){ [ -f $G/$2.ok ] && return; export LP_PORT=$1 LP_OUT=$G/$2; mkdir -p $LP_OUT; if bash $WORKSPACE/modules/test-mark.sh $WORKSPACE/launchpad $2 > $G/$2.txt 2>&1; then touch $G/$2.ok; say "$2 passed"; else say "$2 FAILED"; grep -A4 '^FAIL ' $G/$2.txt | cut -c1-500; fi; }
run(){ [ -f $G/$2.ok ] && return; local p=$1 n=$2; shift 2; if LP_PORT=$p LP_OUT=$G/$n tests/run.sh "$@" > $G/$n.txt 2>&1; then touch $G/$n.ok; say "$n passed"; else say "$n FAILED"; grep -A4 '^FAIL ' $G/$n.txt | cut -c1-500; fi; }
need(){ for s in "$@"; do [ -f $G/$s.ok ] || { say "STOP: $s"; exit 1; }; done; }
docker ps -aq | xargs -r docker rm -fv >/dev/null 2>&1
say "matrix at $(git rev-parse HEAD)"
if [ ! -f $G/built ]; then rm -f dist/*; bash $W/build.sh > $G/build.txt && cp dist/*.zip $W/devdist/ && touch $G/built; fi
(mark 8091 standard; mark 8091 edge; mark 8091 rollover) & (mark 8092 upgrade; mark 8092 edge-upgrade; mark 8092 edge-rollover) & wait
need standard edge upgrade edge-upgrade rollover edge-rollover
if [ ! -f $G/release.ok ]; then
  KEEP=1 LP_PORT=8091 tests/run.sh standard dist install > $G/relgw.txt 2>&1 || { say "STOP: release gateway"; exit 1; }
  bash $W/release.sh > $G/release.log 2>&1 || { say "STOP: release build"; tail -15 $G/release.log | cut -c1-300; exit 1; }
  docker ps -aq | xargs -r docker rm -fv >/dev/null 2>&1; rm -rf $G/rel; mkdir $G/rel; mv dist/*-v3.5.0.zip $G/rel/; (cd $G/rel; sha256sum *.zip > $G/SHA256SUMS); touch $G/release.ok; say "release build passed"
fi
R=$G/rel; O=$W/releases/v3.4.1
(run 8091 zip-standard standard $R; run 8091 zip-edge edge $R) & (run 8092 zip-upgrade standard $R $O; run 8092 zip-edge-upgrade edge $R $O) & wait
need zip-standard zip-edge zip-upgrade zip-edge-upgrade
bash $W/build.sh > /dev/null
if [ ! -f $G/night.ok ]; then
  while [ $(date +%M) -lt 44 ] || [ $(date +%M) -gt 47 ]; do sleep 5; done
  a=$(( (23 - 10#$(date -u +%H) + 24) % 24 )); [ $a -gt 12 ] && z=Etc/GMT+$((24-a)) || z=Etc/GMT-$a; export TZ=$z LP_TIMEZONE=$z; say "across midnight, clock $(date '+%d/%m/%Y %H:%M')"
  (run 8091 night-standard standard dist; run 8091 night-edge edge dist) & (run 8092 night-upgrade standard dist v3.4.1; run 8092 night-edge-upgrade edge dist v3.4.1) & wait
  say "clock $(date '+%d/%m/%Y %H:%M')"; unset TZ LP_TIMEZONE; need night-standard night-edge night-upgrade night-edge-upgrade; touch $G/night.ok
fi
say "END ALL PASSED"
