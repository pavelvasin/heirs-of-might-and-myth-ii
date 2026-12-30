// Run with playwright-core and Chromium. All assets are served from docs.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict'),path=require('node:path');
const docs=path.resolve(__dirname,'../../docs');
(async()=>{
 const browser=await chromium.launch({channel:'chromium'});
 try{
  for(const fail of ['none','primary','all']){
   const page=await browser.newPage(),requests=[],errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',route=>{
    const {pathname}=new URL(route.request().url());
    if(pathname==='/')return route.fulfill({contentType:'text/html',body:'<meta charset="utf-8"><script src="/sorcery.js"></script>'});
    if(pathname.endsWith('.webp')){
     requests.push(pathname);
     if(fail==='all'||(fail==='primary'&&!pathname.endsWith('-small.webp')))return route.abort();
    }
    return route.fulfill({path:path.join(docs,pathname)});
   });
   await page.goto('http://127.0.0.1/');
   const result=await page.evaluate(async()=>{
    const second=createSpellRenderer({}),third=createSpellRenderer({});
    if(second.ready!==third.ready||third.ready!==Sorcery.ready)throw Error('Duplicated image loaders');
    const loaded=await Sorcery.ready;
    const c=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
    const ids=[...Array(65).keys(),101,102],visuals=new Set();
    const drawn=ids.filter(id=>{
     c.clearRect(0,0,96,96);
     if(!second.icon(c,id,48,48,48))return false;
     const data=c.getImageData(21,21,54,54).data;
     visuals.add(data.join(','));
     return true
    });
    return {loaded,drawn:drawn.length,distinct:visuals.size};
   });
   const count=fail==='all'?0:67;
   assert.deepEqual(result,{loaded:Array(5).fill(!!count),drawn:count,distinct:count});
   assert.equal(requests.length,fail==='none'?5:10);
   assert.equal(requests.length,new Set(requests).size);
   assert.deepEqual(errors,[]);
   await page.close();console.log('PASS',fail,result);
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
