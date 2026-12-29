#!/usr/bin/env bash
# Build the importable project zips, a standard and an Edge one for each project.
#
#   ./package.sh                    dist/OEE.zip, OEE_Edge.zip, KPI.zip, KPI_Edge.zip, titled "(dev)"
#   ./package.sh --release          dist/<name>-v<VERSION>.zip for the same four, from a clean tree
#   --skip-<readme|a11y|lint|layout>-check skips one gate
#
# The version is the VERSION file. The a11y and layout gates check the gateway a11y.json names, which has
# to be running this build already. The build is the workspace's modules/package-project.sh, run once per project.
set -euo pipefail
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
PKG_DEV_BUILDS=1

# An authenticated caller only: the setup endpoints can truncate the example tables.
harden() {
  python3 -I - "$1"/com.inductiveautomation.webdev/resources/*/config.json <<'PY'
import json, sys
for p in sys.argv[1:]:
    d = json.load(open(p))
    d["doGet"]["require-auth"] = True
    json.dump(d, open(p, "w"), indent=2)
PY
}

# Turn a staged project into its Edge build: the tag provider is the one Edge owns, `edge`, and the title says so.
# Four forms carry the provider; one that is missed comes back empty instead of failing, so each is checked.
# Not a blanket replace: the script package `launchpad.*`, session.custom.launchpad.* and the device keep their name.
edgeify() {
  local stage=$1 form
  local setup=$stage/ignition/script-python/launchpad/setup/code.py
  find "$stage" -type f \( -name '*.json' -o -name '*.py' -o -name '*.sql' \) -print0 | xargs -0 sed -i \
    -e 's/\[Launchpad\]/[edge]/g' -e 's/prov:launchpad:/prov:edge:/g' \
    -e 's/"provider": "launchpad"/"provider": "edge"/g'
  sed -i 's/^PROVIDER = "launchpad"/PROVIDER = "edge"/' "$setup"
  for form in '\[Launchpad\]' 'prov:launchpad:' '"provider": "launchpad"'; do
    if grep -rl "$form" "$stage" >&2; then echo "package: the files above still carry $form in the Edge build" >&2; exit 1; fi
  done
  grep -q '^PROVIDER = "edge"' "$setup" || { echo "package: the Edge build did not rewrite PROVIDER" >&2; exit 1; }
  for form in 'launchpad\.store' 'session\.custom\.launchpad\.'; do
    grep -rq "$form" "$stage" || { echo "package: the Edge build lost $form" >&2; exit 1; }
  done
  python3 -I - "$stage/project.json" <<'PY'
import json, sys
p = sys.argv[1]
d = json.load(open(p))
d["title"] = d["title"].replace(" (dev)", " (Edge) (dev)")
d["description"] += " Built for Ignition Edge."
json.dump(d, open(p, "w"), indent=2, ensure_ascii=False)
PY
}

pkg_stamp() {
  harden "$1"
  if [ -n "$RELEASE" ]; then pkg_stamp_title "$1"; fi
}

pkg_postbuild() {
  edgeify "$1"
  pkg_stamp "$1"
  pkg_zip "$1" "${PKG_NAME}_Edge"
}

repo_checks() {
  python3 tools/check_resources.py final/OEE final/KPI
  python3 tools/check_columns.py final/OEE
  python3 tools/kpi_seed.py
  python3 tools/check_connections.py final/OEE final/KPI
  [[ "$_args" == *" --skip-layout-check "* ]] && { echo "package: layout check skipped"; return; }
  local proj routes
  for proj in OEE KPI; do
    routes=$(python3 -c "import json; print(' '.join(k for k in json.load(open('final/$proj/com.inductiveautomation.perspective/page-config/config.json'))['pages'] if ':' not in k))")
    # shellcheck disable=SC2086
    node tools/check_page_scroll.js --gateway "${A11Y_GATEWAY:-module-testing}" "$proj" $routes
  done
}

d=$HERE; while [ "$d" != / ] && [ ! -f "$d/modules/package-project.sh" ]; do d=$(dirname "$d"); done
[ -f "$d/modules/package-project.sh" ] || { echo "package: modules/package-project.sh not found above $HERE; build from the workspace" >&2; exit 1; }

# One run per project, each in its own shell; the gates read the whole repo, so the second run skips them.
(
  PKG_NAME=OEE PKG_SRC=final/OEE PKG_GATES="readme a11y lint"
  pkg_prebuild() { repo_checks; }
  . "$d/modules/package-project.sh"
)
(
  PKG_NAME=KPI PKG_SRC=final/KPI PKG_GATES=" "
  . "$d/modules/package-project.sh"
)
