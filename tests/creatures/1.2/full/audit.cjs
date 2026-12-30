// Usage: node audit.cjs REPOSITORY_ROOT trace.json
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const [root,trace]=process.argv.slice(2);
const read=name=>JSON.parse(fs.readFileSync(name,'utf8'));
const data=fs.readFileSync(path.join(root,'docs/Data/sprites.js'),'utf8');
const {units}=JSON.parse(data.split('window.Sprites=')[1].split(';')[0]);
const q=read(trace),original=read(path.join(root,'tests/creatures/coverage.json'));
const first=new Set(original.duels.flatMap(d=>d.units.flatMap(u=>u.frames.map(f=>u.id+'/'+f))));
assert(q.complete&&!q.errors.length&&!q.stats.errors&&!q.stats.fallbacks);
// Original 1.2 traces predate lazy sheets. On newer recordings never count
// a portrait drawn while waiting for an animation as a witnessed pose.
if(q.stream){
 assert(q.stream.checks>0,'No animation sheets inspected');
 assert.equal(q.stream.unready,0,'A combat frame preceded its animation sheet');
}
assert.equal(units.length,66);assert.equal(q.tracks.length,66);
const observed=new Set(),expected=new Set(),native=new Set(),alien=[],missing=[],species=[];
const kinds={};
const sourceInfo=read(path.join(__dirname,'source-cells.json'));
const addedSequences={};
const trackNames=['start','tile-start','moving','tile-end','stop','one-tile','temporary','static','idle-1','idle-2','idle-3','idle-4','idle-5','death','wince','recovery','melee-high','return-high','pierce-high','pierce-return-high','melee-level','return-level','pierce-level','pierce-return-level','melee-low','return-low','pierce-low','pierce-return-low','shoot-high','release-high','shoot-level','release-level','shoot-low','release-low'];
let minSolid=1e10;
function painted(id,index,k){
 if((id===40||id===41)&&index>=40&&index<=45)return index-34;
 if((id===5||id===6)&&index===45)return 3;
 if((id===21||id===22)&&k===13&&index>=49&&index<=55)return index-2;
 return index;
}
const evidence=new Map();
for(const d of q.cases){
 assert.equal(d.left,d.id);
 const target=d.units.find(u=>u.uid===1);
 assert(target&&target.id===d.id);
 if(d.scenario!==11)assert(d.command);
 evidence.set(d.job,d);
}
for(const [id,unit] of units.entries()){
 const meta=q.tracks[id],trackRaw=new Set(),byPose=new Map();
 for(const [k,frames]of meta.seq.entries()){
  for(const frame of frames){
   trackRaw.add(frame);native.add(id+'/'+frame);
   const pose=painted(id,frame,k);
   expected.add(id+'/'+pose);
   if(!byPose.has(pose))byPose.set(pose,[]);
   byPose.get(pose).push([frame,k]);
   if(frame!==pose)addedSequences[id+'/'+frame]=pose;
  }
 }
 const seenNative=new Set(q.cases.filter(d=>d.id===id).flatMap(d=>d.units.filter(u=>u.uid===1).flatMap(u=>u.engine)));
 assert.deepEqual([...trackRaw].sort(),[...seenNative].sort(),meta.name+' native calls');
 const witnesses=q.witnesses[id]||{},seen=new Set(Object.keys(witnesses).map(Number));
 for(const [f,info]of Object.entries(witnesses)){
  const pose=Number(f),key=id+'/'+pose;
  assert(info.changed>=info.solid&&info.solid>=16&&info.uid===1);
  assert.equal(evidence.get(info.job).id,id);
  assert(evidence.get(info.job).units.some(u=>u.uid===1&&u.id===id&&u.poses.includes(pose)&&u.engine.includes(info.source)));
  assert(byPose.get(pose)?.some(([nativeId])=>nativeId===info.source),key);
  minSolid=Math.min(minSolid,info.solid);observed.add(key);
  if(!expected.has(key))alien.push(key);
 }
 const absent=[];
 for(let f=0;f<unit.frames.length;f++){
  if(seen.has(f))continue;
  const key=id+'/'+f;
  if(expected.has(key)){missing.push(key);continue}
  const known=sourceInfo.find(x=>x.id===id&&x.pose===f);
  assert(known,'Unclassified pose '+key);
  kinds[known.reason]=(kinds[known.reason]||0)+1;
  absent.push(known);
 }
 const natural=[...seen].sort((a,b)=>a-b);
 species.push({id,name:meta.name,key:unit.key,frames:unit.frames.length,seen:natural.length,
  repeat:natural.filter(f=>first.has(id+'/'+f)),newlySeen:natural.filter(f=>!first.has(id+'/'+f)),unreferenced:absent});
}
const summary={
 format:1,version:'1.2.0-qa',basis:'Successful calls to Actors.draw during native Arena::Turns or native idle redraws. Two fixed obstacles placed at cells 24 and 79 away from the line of engagement. Each recorded pose changed measured pixels on the combat canvas while the HUD and terrain renderers were enabled. No forced-frame table is used.',
 cases:q.cases.length,subjects:species.length,commanded:q.cases.filter(c=>c.command).length,idle:q.cases.filter(c=>c.scenario===11).length,
 scenarios:Object.fromEntries(q.scenarios.map((n,i)=>[n,q.cases.filter(c=>c.scenario===i).length])),
 canvas:q.canvas,sceneFrames:q.stats.frames,unitDraws:q.stats.draws,errors:q.stats.errors,fallbacks:q.stats.fallbacks,
 previouslySeen:first.size,previouslyOpen:units.reduce((s,u)=>s+u.frames.length,0)-first.size,previouslyAbsentObserved:[...observed].filter(k=>!first.has(k)).length,
 previouslySeenNotRepeated:[...first].filter(k=>!observed.has(k)),allPoseSlots:units.reduce((s,u)=>s+u.frames.length,0),
 nativePairs:native.size,effectivePoses:expected.size,observed:observed.size,unreferenced:species.reduce((n,u)=>n+u.unreferenced.length,0),unreferencedGroups:kinds,
 minimumSolidPixels:minSolid,missingReachable:missing,unexpected:alien,engineAliases:addedSequences,trackNames,species
};
assert.equal(missing.length,0);assert.equal(alien.length,0);assert.equal(first.size,869);
assert.equal(summary.previouslySeenNotRepeated.length,0);
assert.equal(summary.observed+summary.unreferenced,summary.allPoseSlots);
fs.writeFileSync(path.join(path.dirname(trace),'report.json'),JSON.stringify(summary,null,2)+'\n');
const {species:ignored,trackNames:tn,engineAliases:ea,...short}=summary;console.log(short);
