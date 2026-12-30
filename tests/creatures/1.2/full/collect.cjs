// Automated Battle Only player for the scratch build, no game file writes.
const {chromium}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const [scratch,output]=process.argv.slice(2);
if(!scratch||!output)throw Error('Usage: node collect.cjs scratch trace.json');
const names=['move','melee-high','melee-level','melee-low','shoot-high','shoot-level','shoot-low','pierce-high','pierce-level','pierce-low','defeat','idle','one-cell','wince'];
const ids=process.env.IDS?process.env.IDS.split(',').map(Number):Array.from({length:66},(_,i)=>i);
const scenarios=process.env.CASES?process.env.CASES.split(',').map(Number):names.map((_,i)=>i);
const jobs=process.env.JOBS_FILE?JSON.parse(fs.readFileSync(process.env.JOBS_FILE)):ids.flatMap(id=>scenarios.map(n=>n*100+id));
const trace={format:1,scenarios:names,errors:[],cases:[],complete:false};
const keySet=new Set();
const docs=path.resolve(scratch,'docs');
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png','.ogg':'audio/ogg','.mp3':'audio/mpeg'};
const server=http.createServer((req,res)=>{
 const f=path.resolve(docs,'.'+decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname));
 if(!f.startsWith(docs+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404);res.end();return}
 res.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream','Content-Length':fs.statSync(f).size});
 fs.createReadStream(f).pipe(res);
});
function persist(){trace.distinct=keySet.size;fs.writeFileSync(output,JSON.stringify(trace)+'\n')}
(async()=>{
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']});
try{
 const p=await browser.newPage({viewport:{width:960,height:600}});
 p.on('pageerror',e=>{trace.errors.push(e.message.slice(0,160));console.log('PAGE ERROR',e.message.slice(0,300))});
 p.on('console',m=>{
  const msg=m.text();
  if(msg.startsWith('SAMPLE ')){
   const target=String(Number(msg.split(' ')[1])).padStart(2,'0');
   p.screenshot({path:path.join(path.dirname(output),'captures',target+'.jpg'),quality:93}).catch(e=>trace.errors.push(e.message)).finally(()=>p.evaluate(()=>window.frameCaptured=true));
   return;
  }
  if(msg.startsWith('CASE ')){
   const row=JSON.parse(msg.slice(5));trace.cases.push(row);
   for(const u of row.units)for(const pose of u.poses)keySet.add(u.id+'/'+pose);
   if(trace.cases.length%10===0||trace.cases.length<=2){persist();console.log('cases',trace.cases.length,'last',row.job,'distinct',keySet.size)}
  }else if(msg.startsWith('START ')){if(process.env.VERBOSE)console.log(msg)}
  else if(m.type()==='error'||/Combat overlay|Invalid parameters/.test(msg)){trace.errors.push(msg.slice(0,220));console.log('ERROR',msg.slice(0,220))}
 });
 await p.goto('http://127.0.0.1:'+server.address().port+'/index.html');
 await p.waitForFunction(()=>window.__amberReady,null,{timeout:55000});
 await p.evaluate(({jobs,scale})=>{
  const A=window.Actors,B=window.HeirsBattle,g=document.getElementById('glass');
  g.getContext('2d',{willReadFrequently:true});
  const raw=new Map();let row,queue=0;
  const tracks=[],witnesses=[],sheets=[];
  const CX=188,CY=148,COLS=8;
  window.proof={tracks,witnesses,sheets,cell:[CX,CY,COLS]};
  function prepare(ctx,x,y,h){
   const m=ctx.getTransform();
   const l=Math.max(0,Math.floor(m.e+(x-h*1.6-9)*m.a));
   const t=Math.max(0,Math.floor(m.f+(y-h*1.72-12)*m.d));
   const w=Math.min(g.width-l,Math.ceil((h*3.2+19)*m.a));
   const k=Math.min(g.height-t,Math.ceil((h*2+23)*m.d));
   if(w<=0||k<=0)return;
   return {l,t,w,k,data:ctx.getImageData(l,t,w,k).data};
  }
  function witness(ctx,before,id,pose,a){
   const {l,t,w,k,data:b}=before;
   const data=ctx.getImageData(l,t,w,k).data;
   let minx=w,miny=k,maxx=0,maxy=0,changed=0,solid=0;
   let cr=0,cg=0,cb=0,ca=0;
   for(let y=0,j=0;y<k;y++)for(let x=0;x<w;x++,j+=4){
    const u=data[j+3],v=b[j+3];
    if(Math.abs(u-v)<=18&&Math.abs(u*data[j]-v*b[j])<=4590&&Math.abs(u*data[j+1]-v*b[j+1])<=4590&&Math.abs(u*data[j+2]-v*b[j+2])<=4590)continue;
    changed++;if(u>144&&Math.max(data[j],data[j+1],data[j+2])>35)solid++;
    cr+=data[j];cg+=data[j+1];cb+=data[j+2];ca+=u;
    minx=Math.min(minx,x);miny=Math.min(miny,y);maxx=Math.max(maxx,x);maxy=Math.max(maxy,y);
   }
   if(!changed||solid<16)return;
   const x=l+minx,y=t+miny,bw=maxx-minx+1,bh=maxy-miny+1;
   witnesses[id]||={};
   witnesses[id][pose]={job:row.job,uid:a.uid,source:raw.get(a.uid),flags:a.flags,changed,solid,sums:[cr,cg,cb,ca],box:[x,y,bw,bh],frame:B.stats.frames};
   if(!sheets[id]){
    const sheet=document.createElement('canvas');sheet.width=COLS*CX;sheet.height=Math.ceil(Sprites.units[id].frames.length/COLS)*CY;
    sheets[id]=sheet;
   }
   const c=sheets[id].getContext('2d'),ratio=Math.min(1,(CX-6)/bw,(CY-6)/bh);
   const tw=Math.round(bw*ratio),th=Math.round(bh*ratio);
   c.imageSmoothingQuality='high';
   // A crop of what the game has just drawn, with no second sprite draw.
   c.drawImage(g,x,y,bw,bh,Math.floor((pose%COLS+.5)*CX-tw*.5),Math.floor(pose/COLS)*CY+CY-3-th,tw,th);
  }
  window.HeirsBattle=Object.create(B,{prop:{value(...args){
    const ok=B.prop(...args);
    if(row&&args[2]===0&&args[7]>=128&&ok){
     const drawn=row.drawnObjects||=[];if(!drawn.includes(args[7]-128))drawn.push(args[7]-128);
    }
    if(row&&args[2]===1&&ok) row.drawnCommander=true;
    return ok;
  }},troop:{value(...args){
    raw.set(args[8],args[3]);return B.troop(...args);
  }}});
  // Preserve live getters. Spreading A would freeze pendingBattle at false
  // and let the instrumented engine enter combat before the assets arrive.
  const stream=window.proof.stream=A.prepareBattle?{checks:0,unready:0}:undefined;
  window.Actors=Object.create(A,{draw:{value(ctx,id,pose,x,y,h,flip,flags){
    if(stream&&row&&ctx.canvas===g){
      const cache=A.cache,sheet=id+(A.inspect(id,pose,flags)?.pose>=16?100:0);
      stream.checks++;
      if(A.pendingBattle||!cache.pinned.includes(sheet)||!cache.resident.includes(sheet))stream.unready++;
    }
    const needed=row&&id===row.id&&ctx.canvas===g&&!witnesses[id]?.[pose];
    const before=needed&&prepare(ctx,x,y,h);
    const rendered=A.draw(ctx,id,pose,x,y,h,flip,flags);
    if(!row||!rendered||ctx.canvas!==g)return rendered;
    const a=B.units.find(u=>u.id===id&&u.x===x&&u.y===y&&u.frame===pose);
    if(!a)return rendered;
    if(before&&a.uid===1)witness(ctx,before,id,pose,a);
    let stack=row.units.find(u=>u.uid===a.uid);
    if(!stack){stack={uid:a.uid,id,poses:[],engine:[],draws:0,initial:a.count};row.units.push(stack)}
    const f=raw.get(a.uid);
    if(!stack.poses.includes(pose))stack.poses.push(pose);
    if(!stack.engine.includes(f))stack.engine.push(f);
    stack.draws++;stack.final=a.count;
    return rendered;
  }}});
  window.fight={
    track(id,k,values,idles){tracks[id]||={seq:[],idles,name:UnitNames[id]};tracks[id].seq[k]=values},
    next(){return queue<jobs.length?jobs[queue++]:-1},
    formation(id,scenario,from,to,a,d,move,seed,left,right){
      if(scale&&g.width!==960*scale){g.width=960*scale;g.height=600*scale}
      row={job:jobs[queue-1],id,scenario,from,to,a,d,move,seed,left,right,units:[]};
      console.log('START '+row.job);
    },
    obstacle(pos,id){(row.objects ||= []).push([pos,id])},
    command(uid,cmd,enemy){row.command=[uid,cmd,enemy]},
    idleDone(id){const seen=row.units.find(u=>u.uid===1)?.poses||[];return Sprites.units[id].seq.slice(8,13).flat().every(f=>seen.includes(f))},
    finish(command,leftCount,rightCount){row.result=[command,leftCount,rightCount];console.log('CASE '+JSON.stringify(row));row=null},
    complete(){window.qaComplete=true}
  };
 },{jobs,scale:Number(process.env.TEST_SCALE)||0});
 await p.click('#play');await p.locator('.duel').first().click({timeout:20000});await p.waitForTimeout(900);console.log('Setup');
 await p.keyboard.press('Enter',{delay:100});
 await p.waitForFunction(()=>window.qaComplete,null,{timeout:1600000});
 Object.assign(trace,await p.evaluate(()=>({stats:HeirsBattle.stats,terrain:HeirsLand?.stats,tracks:proof.tracks,witnesses:proof.witnesses,cell:proof.cell,
   stream:proof.stream,canvas:[document.getElementById('glass').width,document.getElementById('glass').height]})));
 trace.complete=true;persist();
 const folder=output.replace(/\.json$/,'')+'-sheets';fs.mkdirSync(folder,{recursive:true});
 for(const id of ids){
  const encoded=await p.evaluate(id=>proof.sheets[id]?.toDataURL('image/webp',.9).split(',')[1],id);
  if(encoded)fs.writeFileSync(path.join(folder,String(id).padStart(2,'0')+'.webp'),Buffer.from(encoded,'base64'));
 }
 console.log('Done',trace.cases.length,keySet.size,trace.stats);
}finally{persist();await browser.close();server.close()}
})().catch(e=>{console.error(e.message);server.close();process.exitCode=1});
