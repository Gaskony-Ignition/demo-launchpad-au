# The four suites on one clock that starts at 23:xx, again and again until 01:00 has passed. One gateway at a time.
cd /path/to/demo-launchpad-au; . /tmp/lp-work/env.sh; W=/tmp/lp-work; sha=$(git rev-parse --short HEAD); bad=0
ahead=$(( (23 - 10#$(date -u +%H) + 24) % 24 )); if [ $ahead -gt 12 ]; then z=Etc/GMT+$((24-ahead)); else z=Etc/GMT-$ahead; fi
export TZ=$z LP_TIMEZONE=$z; echo "zone $z, starts $(date '+%d/%m/%Y %H:%M')"
n=0; while [ $(date +%H) = 23 ] || [ $(date +%H) = 00 ]; do n=$((n+1))
 for s in "standard standard" "upgrade standard v3.4.1" "edge edge" "edge-upgrade edge v3.4.1"; do set -- $s; case $(date +%H) in 23|00) ;; *) break ;; esac
  o=$W/mid-$sha/$n-$1; mkdir -p $o; f=$(date '+%H:%M'); LP_OUT=$o tests/run.sh $2 dist $3 > $o.txt 2>&1 && r=passed || { r=FAILED; bad=1; }
  echo "round $n $1: $f to $(date '+%H:%M') $r"; grep -A4 '^FAIL ' $o.txt | cut -c1-500
 done; done; echo "MIDNIGHT DONE bad=$bad"
