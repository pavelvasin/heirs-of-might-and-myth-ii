// Offline, disposable contexts only. Run with playwright-core and Chromium.
// Pass the unpacked Browser directory to test a compact distribution.
const assert=require('node:assert/strict');
const fs=require('node:fs'),zlib=require('node:zlib'),os=require('node:os'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright-core');
const root=process.argv[2]||path.resolve(__dirname,'../../docs');
const dir='/storage/.fheroes2/files/save',errors=[];
const scratch=fs.mkdtempSync(path.join(os.tmpdir(),'heirs-test-'));
const mode=process.env.LANG_GAME||'en';
function check(condition,label){if(!condition)throw Error(label)}
(async()=>{
 const browser=await chromium.launch({channel:'chromium'});
 try{
  async function create(){
   const p=await browser.newPage({viewport:{width:1440,height:900}});
   p.on('pageerror',e=>errors.push(String(e)));
   p.on('requestfailed',r=>errors.push(new URL(r.url()).pathname.split('/').at(-1)));
   await p.addInitScript(lang=>localStorage.setItem('enroth.language',lang),mode);
   await p.goto(pathToFileURL(path.join(root,'index.html')).href);
   await p.waitForFunction(()=>window.__amberReady);
   return p
  }
  let p=await create();
  const key=async k=>{await p.keyboard.press(k,{delay:70});await p.waitForTimeout(680)};
  const files=async()=>p.evaluate(d=>Object.fromEntries(Module.FS.readdir(d).filter(n=>n.endsWith('.sav')).map(n=>[n,Array.from(Module.FS.readFile(d+'/'+n))])),dir);
  const upload=async(name,buffer)=>{
   await p.locator('#transfer input').setInputFiles({name,buffer,mimeType:'application/octet-stream'});
   await p.waitForSelector('.save-confirm button')
  };
  const confirm=async()=>{await p.click('#save-import');await p.waitForSelector('#save-import',{state:'detached'})};
  const back=async()=>{await p.locator('.save-confirm button').first().click()};
  const archive=async()=>{
   const wait=p.waitForEvent('download');await p.click('.save-actions a[href]');const dl=await wait;
   check(dl.suggestedFilename().endsWith('.heirs'),'File name');
   const file=path.join(scratch,'copy.heirs');await dl.saveAs(file);return fs.readFileSync(file)
  };
  for(const sel of ['#play','.standard','.begin'])await p.locator(sel).first().click();
  await p.waitForFunction(()=>HeirsMap.active);await p.waitForTimeout(1200);
  await key('s');await key('Enter');await p.waitForTimeout(500);
  const before=await files(),name=Object.keys(before)[0],bytes=Buffer.from(before[name]);
  await p.click('#more');await p.locator('#pausemenu button').nth(1).click();
  const copy=await archive();
  await key('Escape');check(await p.evaluate(()=>HeirsMap.active&&!document.getElementById('scroll').open),'Key leakage');
  await p.context().close();
  p=await create();await p.click('#saves');
  const unpacked=zlib.gunzipSync(copy);
  const broken=Buffer.from(unpacked);
  broken.write('../',broken.indexOf(name));
  for(const [label,data] of [['bad.heirs',copy.subarray(0,40)],['path.heirs',zlib.gzipSync(broken)],['short.sav',bytes.subarray(0,-1)]]){
   await upload(label,data);
   assert.equal(await p.locator('#save-import').count(),0);
   await back()
  }
  await upload('games.heirs',copy);await confirm();assert.deepEqual(await files(),before);
  await p.reload();await p.waitForFunction(()=>window.__amberReady);assert.deepEqual(await files(),before);
  await p.click('#saves');await upload('games.heirs',copy);
  assert.equal(await p.locator('#save-import').count(),0);await back();
  // Alter only the time stamp in the real save header to simulate a later
  // save of the same game with the same name.
  const later=Buffer.from(bytes);
  let pos=15;for(let i=0;i<3;i++)pos+=4+later.readUInt32BE(pos);
  later[pos+6+2*later[pos+5]+19]^=1;
  await upload(name,later);
  assert.match(await p.locator('.save-list').innerText(),/_2\.sav/);
  await p.evaluate(()=>{window.flush=Gold.sync;Gold.sync=()=>Promise.reject(Error('Test write failure'))});
  await p.click('#save-import');await p.waitForFunction(()=>!document.querySelector('#save-import')?.disabled);
  assert.deepEqual(await files(),before);
  await p.evaluate(()=>{Gold.sync=window.flush});
  await confirm();const both=await files();assert.equal(Object.keys(both).length,2);
  assert.deepEqual(both[name],before[name]);assert.deepEqual(both[name.replace('.sav','_2.sav')],[...later]);
  await back();await p.click('#saves');const multiple=await archive();await p.context().close();
  p=await create();await p.click('#saves');await upload('both.heirs',multiple);await confirm();
  assert.deepEqual(await files(),both);
  await p.click('#save-load');await p.waitForTimeout(1600);await key('Enter');
  await p.waitForFunction(()=>HeirsMap.active);assert.deepEqual(errors,[]);
  console.log(mode,'passed: archive, native save, traversal, truncation, duplicate, rollback, rename, reload, multi-save, return to map')
 }finally{
  await browser.close();fs.rmSync(scratch,{recursive:true,force:true})
 }
})().catch(e=>{console.error(e);process.exitCode=1});
