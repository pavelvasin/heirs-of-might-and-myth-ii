// Fingerprints only, no source image data. Supply the v1.0.1 docs folder.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),{createHash}=require('node:crypto');
const docs=process.argv[2],data=fs.readFileSync(path.join(docs,'Data/sprites.js'),'utf8');
const {units}=JSON.parse(data.split('window.Sprites=')[1].split(';')[0]);
const src=fs.readFileSync(path.join(docs,'Data/book-04.js'),'utf8');
const agg=zlib.gunzipSync(Buffer.from(JSON.parse('['+src.slice('Gold.load('.length,-2)+']')[1],'base64'));
const total=agg.readUInt16LE(),dir=new Map(),records=[];
const sha=b=>createHash('sha256').update(b).digest('hex');
if(sha(agg)!=='7a11c86db8ec8fbf19d810c1f7ebf9d8520f63fbdc42d6f51f7538654004315d')throw Error('Use the archive supplied with v1.0.1');
for(let i=0;i<total;i++){
 const at=agg.length-15*(total-i),p=agg.readUInt32LE(6+12*i);
 const name=agg.subarray(at,at+15).toString('ascii').split('\0')[0];
 dir.set(name,agg.subarray(p,p+agg.readUInt32LE(10+12*i)));
}
function label(id,pose){
 if([1,2].includes(id))return 'sword-ready';
 if([21,22].includes(id))return pose===26?'axe-ready':'fallen-dwarf';
 if([23,24].includes(id))return 'bow-ready';
 if(id===29)return pose<47?'blade-strike':'bow-shot';
 if(id>=35&&id<=37)return 'downward-breath';
 if(id===42)return 'raised-beak';
 if(id===56)return 'collapse';
 if(id===61)return 'lowered-arm';
 throw Error(id+'/'+pose);
}
for(const [id,unit]of units.entries()){
 const blob=dir.get(unit.key+'.ICN'),frames=unit.frames.map((v,k)=>blob.subarray(6+blob.readUInt32LE(15+k*13),k+1<unit.frames.length?6+blob.readUInt32LE(28+k*13):blob.length));
 const active=new Set(unit.seq.flat());
 for(const [pose,bytes]of frames.entries()){
  if(active.has(pose))continue;
  const [x,y,width,height]=unit.frames[pose],record={id,pose,width,height,sha256:sha(bytes)};
  const same=frames.findIndex((b,k)=>active.has(k)&&b.equals(bytes));
  if(width*height===1)record.reason='one-pixel';
  else if(same>=0){record.reason='duplicate';record.matches=same}
  else {record.reason='unassigned';record.archivalSubject=label(id,pose)}
  records.push(record)
 }
}
fs.writeFileSync(path.join(__dirname,'source-cells.json'),JSON.stringify(records,null,2)+'\n');
