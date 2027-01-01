# after a restart of the machine: docker and the workspace mount
(setsid dockerd > /tmp/dockerd.log 2>&1 &); for i in $(seq 60); do docker info >/dev/null 2>&1 && break; sleep 1; done
mountpoint -q /tmp/lp-work/ws/launchpad || mount --bind /path/to/demo-launchpad-au /tmp/lp-work/ws/launchpad
