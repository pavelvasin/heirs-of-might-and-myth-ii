'use strict';
// node --test tests/media/cursors.test.cjs
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),{gunzipSync}=require('node:zlib');
const {unpack,parse,decode,sum,transparent}=require('./codec.cjs');
const inventory=require('./inventory-1.2.json').images.filter(i=>i.group.startsWith('cursor.'));
const archive=name=>{
 const book=name==='HEROES2.AGG'?'book-04.js':'book-05.js';
 const code=fs.readFileSync(path.resolve(__dirname,'../../docs/Data',book),'ascii');
 const [index,b64]=JSON.parse('['+code.slice(10,-2)+']');
 const [,start,len]=index.find(([file])=>file==='/game/data/'+name.toLowerCase());
 return unpack(gunzipSync(Buffer.from(b64,'base64')).subarray(start,start+len))
};
// See gui/cursor.cpp SetOffset. The two vertical swords follow their
// sprite width. The classic battle pointer is frame 6, not frame 0.
function checkHotspot(name,i,pixels,w,visible){
 let hot;
 if(name==='CMSE'){
  hot=[[0,0],[20,5],[25,7],[20,20],[5,20],[5,7],[5,5],[w>>1,5],[w>>1,25]][i-6]
 }else if((name==='ADVM'||name==='MOUS')&&(i===0||i===40))hot=[0,0];
 if(hot)assert.ok(visible(pixels[hot[0]+w*hot[1]]),name+' '+i+' has an invisible hotspot')
}
test('All cursor masks and color sprites have been replaced with functional artwork',()=>{
 let masks=0,sheets=0,frames=0;
 for(const id of ['HEROES2.AGG','HEROES2X.AGG']){
  const entries=archive(id);
  for(const file of inventory.filter(i=>i.archive===id)){
   const {name}=file,kind=name.slice(0,4),raw=entries.get(name);
   assert.ok(raw,name);
   assert.notEqual(sum(raw),file.sourceSha256||file.sha256,name);
   if(file.format==='bmp'){
    // image_tool.cpp uses a 6-byte header and one ternary value per pixel.
    assert.equal(raw.length,1030);
    assert.equal(raw.readUInt16LE(2),32);assert.equal(raw.readUInt16LE(4),32);
    const pixels=raw.subarray(6);
    assert.deepEqual(new Set(pixels),new Set([0,1,2]),name);
    const i=Number(name.slice(6,8))-(kind==='SPEL'?0:1);
    checkHotspot(kind,i,pixels,32,n=>n===1||n===2);
    masks++
   }else{
    const list=parse(raw);
    assert.equal(list.length,file.frames,name);
    for(const [i,frame] of list.entries()){
     const pixels=decode(frame),visible=n=>n>=10&&n<transparent;
     assert.ok(pixels.includes(transparent)&&pixels.some(visible),name+' '+i);
     checkHotspot(kind,i,pixels,frame.w,visible);frames++
    }
    sheets++
   }
  }
 }
 assert.deepEqual([masks,sheets,frames],[109,4,137])
});
