const t=require('/path/to/demo-launchpad-au/tests/lib');const fs=require('fs');
(async()=>{const b=await t.chromium.launch();let lost=0,n=0;const end=Date.now()+Number(process.argv[2])*1000;
await Promise.all([1,2,3,4].map(async(k)=>{const ctx=await b.newContext({viewport:{width:1366,height:640},userAgent:t.UA});const page=await ctx.newPage();page.setDefaultTimeout(60000);let fr=[];
page.on('websocket',ws=>{ws.on('framesent',f=>fr.push(['C>S',Date.now(),String(f.payload)]));ws.on('framereceived',f=>fr.push(['S>C',Date.now(),String(f.payload)]))});
const box=page.locator('.ia_popup').last();const B=(n)=>t.button(box,n);const input=(i)=>box.locator('input.ia_inputField:visible').nth(i);
for(let i=0;Date.now()<end;i++){const nm=`F${k}x${i}`;fr=[];
 await t.openPage(page,t.URL,'OEE','/settings',120000);await t.button(page,'Line Rates...').click();await t.button(page,'Manage Rates').click();await page.locator('#popup-oee-manage-rates-popup .ia_table').getByText('default',{exact:true}).waitFor();
 await t.button(page,'Add New Rate').click();await B('Save New Rate').waitFor();await B('Cancel').click();await t.becomes('closed',()=>B('Save New Rate').isVisible(),false,60000);
 await t.button(page,'Add New Rate').click();await input(0).fill(nm);await input(0).blur();await t.type(page,input(1),1200);await input(2).fill('cartons');await input(2).blur();await B('Save New Rate').click();
 const got=await t.becomes('stored '+nm,async()=>(await t.sql('OEE',"SELECT uom,target_rate FROM ex_launchpad_oee_rate WHERE rate_name=?",[nm]))[0]||null,v=>!!v,15000).catch(e=>['no row '+e.message]);n++;await t.ask({update:'DELETE FROM ex_launchpad_oee_rate WHERE rate_name=?',args:[nm],db:'OEE'});
 if(got[0]!=='cartons'||got[1]!==1200){lost++;console.log(nm,JSON.stringify(got));fs.writeFileSync(`/tmp/lp-work/lost-${nm}.json`,JSON.stringify(fr));}
 await t.becomes('form closed',()=>B('Save New Rate').isVisible(),false,60000).catch(()=>{});
}await ctx.close();}));
await t.ask({update:"DELETE FROM ex_launchpad_oee_rate WHERE rate_name LIKE 'F%'",db:'OEE'});
console.log('lost',lost,'of',n);await b.close();process.exit()})()
