T=$TOOLKIT; cd $WORKSPACE/launchpad; mkdir -p /tmp/lp-work/devdist; cp dist/*.zip /tmp/lp-work/devdist/
NODE_PATH=/tmp/lp-work/axe/node_modules:/opt/node-tools/node_modules IGNITION_TOOLKIT=$T A11Y_CHECK=$T/plugins/ignition/skills/verify-view/tool/a11y-check.js PKG_CATALOGUE=$CATALOGUE ./package.sh --release
