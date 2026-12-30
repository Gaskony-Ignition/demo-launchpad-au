cd /path/to/demo-launchpad-au; bad=0
r(){ local n=$1; shift; LP_OUT=/tmp/lp-work/r-$n tests/run.sh "$@" > /tmp/lp-work/r-$n.txt 2>&1 && echo "$n passed" || { bad=1; echo "$n FAILED"; grep -A4 "^FAIL " /tmp/lp-work/r-$n.txt | cut -c1-500; }; }
r standard standard /tmp/lp-work/rel; r upgrade standard /tmp/lp-work/rel /tmp/lp-work/v341; r edge edge /tmp/lp-work/rel; r edge-upgrade edge /tmp/lp-work/rel /tmp/lp-work/v341; exit $bad
