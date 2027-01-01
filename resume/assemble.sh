set -e; W=/tmp/lp-work; cd $W/rcwt; rm -rf gate; mkdir -p gate/zips gate/logs/build gate/logs/release-zips gate/logs/across-midnight
cl(){ sed -E 's/\x1b\[[0-9;]*m//g; /^logs: /d; s#/tmp/lp-work[^ ]*##g; s#no dashboard catalogue at [^;]*;#no catalogue of projects here;#' "$1"; }
cp $W/rel/*.zip gate/zips/; cp $W/SHA256SUMS gate/SHA256SUMS; cp $W/breaks.md gate/breaks.md
for s in standard upgrade edge edge-upgrade rollover edge-rollover; do cl $W/m-d0cc4fa/$s.txt > gate/logs/build/$s.txt; done
for s in standard upgrade edge edge-upgrade; do cl $W/r-$s.txt > gate/logs/release-zips/$s.txt; done
cl $W/release.log | grep -v "excepted: " > gate/logs/package.txt
for f in $W/mid-d0cc4fa/*.txt; do cl $f > gate/logs/across-midnight/$(basename $f); done
cl $W/midnight.log > gate/logs/across-midnight/round.txt
cp $W/GATE.md gate/GATE.md; cp $W/notes.md gate/RELEASE-NOTES.md
