# putzip.sh <zip> <project> : a zip's files over the project on the gateway $LP_CONTAINER, and a scan
. /tmp/lp-work/env.sh; C=${LP_CONTAINER:-launchpad-install-test-8091}; D=/usr/local/bin/ignition/data/projects/$2; U=$(mktemp -d /tmp/lp-work/up.XXXX); unzip -q $1 -d $U; [ $2 = Edge ] && cp -r /path/to/demo-launchpad-au/tests/probe/com.inductiveautomation.webdev $U/
docker exec -u root $C sh -c "rm -rf $D/*"; tar -C $U -cf - . | docker exec -i -u root $C tar --warning=no-timestamp -C $D -xf -; docker exec -u root $C chown -R ignition:ignition $D; rm -rf $U
