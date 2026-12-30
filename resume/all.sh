cd /path/to/demo-launchpad-au; unset LP_EDITION LP_ONE LP_TIMEZONE
bash /tmp/lp-work/marks.sh || { echo "STOP: marks"; exit 1; }
KEEP=1 tests/run.sh standard dist install > /tmp/lp-work/relgw.txt 2>&1 || { echo "STOP: gateway"; exit 1; }
bash /tmp/lp-work/release.sh > /tmp/lp-work/release.log 2>&1 || { echo "STOP: release"; tail -20 /tmp/lp-work/release.log; exit 1; }
docker compose -f testbed/docker-compose.yml down -v >/dev/null 2>&1
rm -rf /tmp/lp-work/rel; mkdir /tmp/lp-work/rel; mv dist/*-v3.5.0.zip /tmp/lp-work/rel/; ls /tmp/lp-work/rel; (cd /tmp/lp-work/rel; sha256sum *.zip | tee /tmp/lp-work/SHA256SUMS)
bash /tmp/lp-work/relrun.sh || { echo "STOP: release zips"; exit 1; }
echo ALL DONE; git status --short
