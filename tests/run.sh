#!/bin/bash
# Prove a pair of zips on a gateway that has never seen them, the way a user installs them, then run every suite.
#
#   tests/run.sh standard|edge <folder of the zips> [<release to upgrade from, as v3.4.1, or a folder of its zips>] [suite ...]
#
# The zips are <project>-v*.zip or a dev build's <project>.zip. An older release is installed, set up and used first.
# On Edge, LP_ONLY=OEE or KPI runs one of the two.
# LP_CLOCK=23 gives the gateway, the browser and the tests a time zone where the hour is now 23, to run across a midnight.
# LP_PORT (default 8091) gives the gateway its port and its names, so that two runs can go on side by side.
# KEEP=1 leaves the gateway up. Results go to $LP_OUT (default: a new folder under /tmp), one log a suite.
set -u
cd "$(dirname "$0")/.."
export LP_EDITION=$1 LP_PORT=${LP_PORT:-8091}
export LP_URL=http://localhost:$LP_PORT LP_CONTAINER=launchpad-install-test-$LP_PORT
ZIPS=$2; shift 2
OLD=""
if [ -d "${1:-}" ]; then OLD=$1; shift
elif [ -n "${1:-}" ] && [ -d "${LP_RELEASES:-/nowhere}/$1" ]; then OLD=$LP_RELEASES/$1; shift   # already downloaded
elif [[ "${1:-}" =~ ^v[0-9.]+$ ]]; then
  OLD=$(mktemp -d /tmp/launchpad-old.XXXX)
  for f in OEE KPI OEE_Edge KPI_Edge; do
    curl -fsSL -o "$OLD/$f.zip" "https://github.com/Gaskony-Ignition/demo-launchpad-au/releases/download/$1/$f-${1#v}.zip" \
      || curl -fsSL -o "$OLD/$f.zip" "https://github.com/Gaskony-Ignition/demo-launchpad-au/releases/download/$1/$f-$1.zip" \
      || { echo "cannot download $f of $1; pass a folder that holds its zips" >&2; exit 2; }
  done
  shift
fi
SUITES=${*:-install setup oee kpi dashboard screens}
export LP_OUT=${LP_OUT:-$(mktemp -d /tmp/launchpad-tests.XXXX)}; mkdir -p "$LP_OUT"
export LP_SHOTS=$LP_OUT/shots

# zip_of <folder> <project>: the one zip of that project and edition, by the new name or an older one
zip_of() {
  local n=$2; [ "$LP_EDITION" = edge ] && n=${2}_Edge
  local f=("$1/$n".zip "$1/$n"-*.zip) hit=()
  for x in "${f[@]}"; do [ -f "$x" ] && hit+=("$x"); done
  [ ${#hit[@]} = 1 ] || { echo "want one $n zip in $1, found ${#hit[@]}" >&2; exit 2; }
  realpath "${hit[0]}"
}
# A zone of whole hours. To keep one clock over several runs, set TZ and LP_TIMEZONE to it instead.
if [ "${LP_CLOCK:-}" ]; then
  ahead=$(( (10#$LP_CLOCK - 10#$(date -u +%H) + 24) % 24 ))
  # The names have their sign the wrong way round: Etc/GMT-5 is five hours ahead.
  if [ $ahead -gt 12 ]; then TZ=Etc/GMT+$((24 - ahead)); else TZ=Etc/GMT-$ahead; fi
  export TZ LP_TIMEZONE=$TZ
fi
# The rollover and stop suites need a gateway whose midnight comes about twelve minutes after it starts.
timezone() {
  case " $SUITES " in *" rollover "*|*" stop "*) ;; *) return ;; esac
  local ahead=$(( (1440 + 23*60 + 48 - $(date -u +%-H)*60 - $(date -u +%-M)) % 1440 )) sign=+
  [ $ahead -gt 720 ] && { ahead=$((1440 - ahead)); sign=-; }
  export LP_TIMEZONE=$(printf 'GMT%s%02d:%02d' $sign $((ahead / 60)) $((ahead % 60)))
}
compose() { docker compose -p launchpad-$LP_PORT -f testbed/docker-compose.yml "$@"; }
gateway() {
  compose down -v > /dev/null 2>&1
  compose up -d > "$LP_OUT/compose.log" 2>&1 || { cat "$LP_OUT/compose.log"; exit 2; }
  local n; for n in $(seq 240); do curl -s -m 3 "$LP_URL/StatusPing" | grep -q '"RUNNING"' && return; sleep 1; done
  echo "the gateway did not start"; exit 2
}
[ "${KEEP:-}" ] || trap 'compose down -v > /dev/null 2>&1' EXIT

bad=0
suite() {  # suite <name>: run it, show its verdict lines, keep the whole log
  local log="$LP_OUT/${LP_ONE:+$LP_ONE-}$1.log"
  node "tests/$1.js" > "$log" 2>&1 || bad=1
  grep -E "^(ok|FAIL|      )|passed$" "$log" | grep -vE "^      (Call log|\[|at )"
}
run() {
  export LP_OEE_ZIP LP_KPI_ZIP LP_OLD_OEE_ZIP LP_OLD_KPI_ZIP
  LP_OEE_ZIP=$(zip_of "$ZIPS" OEE) && LP_KPI_ZIP=$(zip_of "$ZIPS" KPI) || exit 2
  if [ "$OLD" ]; then LP_OLD_OEE_ZIP=$(zip_of "$OLD" OEE) && LP_OLD_KPI_ZIP=$(zip_of "$OLD" KPI) || exit 2; fi
  timezone; gateway
  local s; for s in $SUITES; do
    case "${LP_ONE:-}:$s" in OEE:kpi|OEE:dashboard|KPI:oee) continue ;; esac
    suite "$s"
  done
  docker logs $LP_CONTAINER > "$LP_OUT/${LP_ONE:+$LP_ONE-}gateway.log" 2>&1
}
if [ "$LP_EDITION" = edge ]; then
  # An Edge gateway holds one project, so each of the two gets a gateway of its own.
  for LP_ONE in ${LP_ONLY:-OEE KPI}; do export LP_ONE; echo "== $LP_ONE on Edge"; run; done
else
  run
fi
echo "logs: $LP_OUT"
[ $bad = 0 ] && echo "ALL PASSED" || { echo "FAILED"; exit 1; }
