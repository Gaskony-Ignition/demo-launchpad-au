export LP_RELEASES=/tmp/lp-work/releases; R=$WORKSPACE/launchpad; sha=$(git -C $R rev-parse --short HEAD)
for s in ${*:-standard edge upgrade edge-upgrade rollover edge-rollover}; do
  export LP_OUT=/tmp/lp-work/m-$sha/$s; mkdir -p $LP_OUT
  bash $WORKSPACE/modules/test-mark.sh $R $s > /tmp/lp-work/m-$sha/$s.txt 2>&1 || { echo "$s FAILED"; grep -A4 "^FAIL " /tmp/lp-work/m-$sha/$s.txt | cut -c1-600; bad=1; continue; }
  echo "$s passed"
done; exit ${bad:-0}
