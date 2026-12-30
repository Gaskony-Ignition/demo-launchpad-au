# build, put the four zips' files on the running gateway, rescan
cd /path/to/demo-launchpad-au; bash /tmp/lp-work/build.sh; C=launchpad-install-test; D=/usr/local/bin/ignition/data/projects
for p in ${*:-OEE KPI}; do rm -rf /tmp/lp-work/up; mkdir /tmp/lp-work/up; unzip -q dist/$p.zip -d /tmp/lp-work/up; docker exec -u root $C sh -c "rm -rf $D/$p/*"; tar -C /tmp/lp-work/up -cf - . | docker exec -i -u root $C tar --warning=no-timestamp -C $D/$p -xf -; docker exec -u root $C chown -R ignition:ignition $D/$p; done
curl -s -u $LP_LOGIN -H 'Content-Type: application/json' -d '{"scan":"projects"}' localhost:8091/system/webdev/LpProbe/probe; sleep 8
