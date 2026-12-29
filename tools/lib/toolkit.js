// Find Playwright for these dev scripts: an installed one, else the Ignition toolkit's
// (IGNITION_TOOLKIT points at its checkout, which also holds the gateway credentials).
const fs = require('fs');
const path = require('path');

const ROOTS = process.env.IGNITION_TOOLKIT ? [process.env.IGNITION_TOOLKIT] : [];
const PLAYWRIGHT = [].concat(...ROOTS.map((r) => [
  path.join(r, 'plugins/ignition/skills/verify-view/tool/node_modules/playwright'),
  path.join(r, 'plugins/ignition/skills/scan/tool/node_modules/playwright'),
]));

function playwright(who) {
  for (const p of [null].concat(PLAYWRIGHT)) {
    try { return p ? require(p) : require('playwright'); } catch (e) { /* next */ }
  }
  console.error(`${who || 'tools'}: playwright not found: install it, or point IGNITION_TOOLKIT at the toolkit checkout`);
  process.exit(2);
}

// <toolkit>/plugins/ignition/<rel>, first root that has it; undefined if none do.
function toolkitFile(rel) {
  return ROOTS.map((r) => path.join(r, 'plugins/ignition', rel)).find((p) => fs.existsSync(p));
}

module.exports = { playwright, toolkitFile, ROOTS };
