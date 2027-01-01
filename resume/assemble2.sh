set -e; W=/tmp/lp-work; sha=$(git -C /path/to/demo-launchpad-au rev-parse --short=7 cloud/finish); G=$W/end-$sha; [ -f $G/night.ok ]
cd /path/to/demo-launchpad-au; git worktree prune; [ -d $W/rcb ] || git worktree add -q -B cloud/rc-3.5.0-b $W/rcb cloud/finish; cd $W/rcb; git reset -q --hard cloud/finish
python3 $W/mkbreaks.py >/dev/null; { echo; echo "## The accessibility check"; echo; echo "**The ink of the dark themes on the light themes' buttons**"; echo; echo '```'; cat $W/brk-ink.txt; echo '```'; } >> $W/breaks.md; sed -i 's/\/tmp\/lp-work[^ ]*//g; s/[[:space:]]*$//' $W/breaks.md
mkdir -p gate/zips gate/logs/{build,release-zips,across-midnight}
cl(){ sed -E 's/\x1b\[[0-9;]*m//g; /^logs: /d; s#/tmp/lp[^ ]*##g; s#no dashboard catalogue at [^;]*;#no catalogue of projects here;#' "$1"; }
cp $G/rel/*.zip gate/zips/; cp $G/SHA256SUMS gate/; cp $W/breaks.md gate/; cp $W/notes.md gate/RELEASE-NOTES.md; cp $W/GATE2.md gate/GATE.md
for s in standard upgrade edge edge-upgrade rollover edge-rollover; do cl $G/$s.txt > gate/logs/build/$s.txt; done
for s in standard upgrade edge edge-upgrade; do cl $G/zip-$s.txt > gate/logs/release-zips/$s.txt; cl $G/night-$s.txt > gate/logs/across-midnight/$s.txt; done
cl $G/release.log | grep -v "excepted: " > gate/logs/package.txt
(cd gate/zips && sha256sum -c ../SHA256SUMS)
