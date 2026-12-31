// README pictures, 1600x1000 at double density, from the gateway that is up.
const t=require('/path/to/demo-launchpad-au/tests/lib');const D=process.argv[2];
(async()=>{const b=await t.chromium.launch();const ctx=await b.newContext({viewport:{width:1600,height:1000},deviceScaleFactor:2,userAgent:t.UA,locale:'en-AU'});const page=await ctx.newPage();page.setDefaultTimeout(30000);
const settle=async()=>{let last='';await t.until('a still page',async()=>{const s=await page.evaluate(()=>[...document.querySelectorAll('svg path')].map(e=>e.getAttribute('d')).join('').length+':'+document.querySelectorAll('.ia_qualityOverlay--error').length);const same=s===last&&s.endsWith(':0');last=s;return same},40000,1500)};
const shot=async(n)=>{await (n==='kpi-dashboard'?new Promise(r=>setTimeout(r,8000)):settle());await page.mouse.move(1590,990);await page.screenshot({path:`${D}/${n}.png`});console.log(n)};
const seen=(x)=>page.locator(`:text("${x}"):visible`).first().waitFor();
await t.openPage(page,t.URL,'OEE','/');await seen('Line 7');await shot('oee-overview');
await t.openPage(page,t.URL,'OEE','/line-view');await seen('Top Production');await shot('oee-line-view');
await t.openPage(page,t.URL,'OEE','/production-summary');await seen('Line 7');await shot('oee-production');
await t.openPage(page,t.URL,'OEE','/settings');await t.button(page,'Check').click();await page.getByText(/everything is in place/).waitFor();await shot('oee-setup');
await t.choose(page,page.locator('.ia_dropdown:visible').first(),'Light');await page.locator('link[href*="/light.css"], link[href*="light.css"]').first().waitFor({state:'attached'});await t.button(page,'Overview').click();await seen('Line 7');await shot('oee-overview-light-theme');
await t.openPage(page,t.URL,'KPI','/');await seen('3,4');await shot('kpi-overview');
await t.openPage(page,t.URL,'KPI','/dashboard');await seen('Battery Capacity');await shot('kpi-dashboard');
await b.close();process.exit()})().catch(e=>{console.error(e);process.exit(1)})
