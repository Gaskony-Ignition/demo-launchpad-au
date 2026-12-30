// breaks.js <batch>: break things on the running gateway, show the tests fail, put the originals back.
const {execFileSync,spawn}=require('child_process');const fs=require('fs');const path=require('path');
const R='/path/to/demo-launchpad-au';const C='launchpad-install-test';const G='/usr/local/bin/ignition/data/projects';
const P='com.inductiveautomation.perspective/';const VO=P+'views/Launchpad/Oee/';const VK=P+'views/Launchpad/Kpi/';const S='ignition/script-python/launchpad/';const Q='ignition/named-query/Launchpad/Oee/';
const all=(a,b)=>(s)=>s.split(a).join(b);
const noBi=all('"bidirectional": true','"bidirectional": false');
const POP='Launchpad/Kpi/EmbeddedViews/Popup';
const css=all('@media (max-height: 999px)','@media (max-height: 99px)');
// [proj, file, change, words for the record, suite, only]
const B=require('/tmp/lp-work/batches.js')({all,noBi,POP,css,VO,VK,S,Q,P});
const put=(proj,file,text)=>{const t=path.join('/tmp/lp-work','brk.tmp');fs.writeFileSync(t,text);execFileSync('docker',['cp','-q',t,`${C}:${G}/${proj}/${file}`]);execFileSync('docker',['exec','-u','root',C,'chown','ignition:ignition',`${G}/${proj}/${file}`]);};
const scan=async()=>{const r=await fetch('http://localhost:8091/system/webdev/LpProbe/probe',{method:'POST',body:'{"scan":"projects"}',headers:{Authorization:'Basic '+Buffer.from(process.env.LP_LOGIN).toString('base64'),'Content-Type':'application/json'}});if(!r.ok)throw new Error('scan '+r.status);await new Promise(r=>setTimeout(r,4000))};
const run=(suite,only)=>new Promise((done)=>{let o='';const p=spawn('node',[`tests/${suite}.js`,'--only',only],{cwd:R,env:{...process.env,LP_SHOTS:'/tmp/lp-work/brkshots'}});p.stdout.on('data',d=>o+=d);p.stderr.on('data',d=>o+=d);p.on('close',()=>done(o))});
(async()=>{
 for(const name of process.argv.slice(2)){const ms=B[name];const orig={};
  for(const [proj,file,ch,why] of ms){if(!file)continue;const k=proj+'|'+file;const now=orig[k]?orig[k].now:fs.readFileSync(`/tmp/lp-work/pkg/${proj}/${file}`,'utf8');const nxt=ch(now);if(nxt===now){console.log('NOCHANGE',why);process.exit(1)}orig[k]={proj,file,src:orig[k]?orig[k].src:now,now:nxt};}
  for(const o of Object.values(orig))put(o.proj,o.file,o.now);await scan();
  const jobs=ms.filter(m=>m[4]);const res=[];const q=jobs.slice();
  await Promise.all((name[0]==="t"?[1]:[1,2,3]).map(async()=>{for(let m;(m=q.shift());){const o=await run(m[4],m[5]);res.push([m,o])}}));
  for(const o of Object.values(orig))put(o.proj,o.file,o.src);await scan();
  for(const [m,o] of res){const keep=o.split('\n').filter(l=>/^(FAIL|ok)/.test(l)||(/^      \S/.test(l)&&!/Call log|^\s+\[|\/shots?\/|brkshots/.test(l))).map(l=>l.replace(/\x1b\[\d+m/g,'').slice(0,260));
   const bad=keep.some(l=>l.startsWith('FAIL'));console.log(bad?'BROKE':'*** STILL PASSES',m[3]);
   if(!keep.length)console.log(o.slice(-600));fs.appendFileSync('/tmp/lp-work/breaks.jsonl',JSON.stringify({suite:m[4],only:m[5],why:m[3],bad,out:keep.slice(0,90)})+'\n');if(!bad)console.log(keep.slice(0,6).join('\n'))}
 }})();
