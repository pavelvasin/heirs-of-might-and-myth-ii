'use strict';
// Self-contained PNG checker regression tests. node --test tests/media/workshop.test.cjs
const {test}=require('node:test'),assert=require('node:assert/strict');
const {crc32,deflateSync}=require('node:zlib');
const {decode,measure}=require('./check-workshop.cjs');

function chunk(name,data){
 const type=Buffer.from(name),header=Buffer.alloc(4),tail=Buffer.alloc(4);
 header.writeUInt32BE(data.length);
 tail.writeUInt32BE(crc32(Buffer.concat([type,data])));
 return Buffer.concat([header,type,data,tail]);
}
function twoPixels(filter){
 const hdr=Buffer.alloc(13);hdr.writeUInt32BE(2,0);hdr.writeUInt32BE(1,4);hdr[8]=8;hdr[9]=6;
 // One black pixel and one white pixel. Both are fully opaque.
 const alpha=filter===1||filter===4?0:filter===3?128:255;
 const data=Buffer.from([filter,0,0,0,255,255,255,255,alpha]);
 return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',hdr),
  chunk('IDAT',deflateSync(data)),chunk('IEND',Buffer.alloc(0))]);
}
const rect={left:0,top:0,w:2,h:1};
test('All five PNG filters produce equivalent RGBA values',()=>{
 for(let filter=0;filter<=4;filter++){
  const image=decode(twoPixels(filter));
  assert.deepEqual([...image.pixels],[0,0,0,255,255,255,255,255]);
  const result=measure(image,rect,new Uint8Array(2),true);
  assert.equal(result.white,1);assert.equal(result.dark,1);
 }
});
test('Reject corrupted or truncated atlases',()=>{
 const original=twoPixels(0),bad=original.slice();bad[42]^=8;
 assert.throws(()=>decode(bad),/CRC/);
 assert.throws(()=>decode(twoPixels(0).subarray(0,-12)));
 assert.throws(()=>decode(twoPixels(5)));
});
test('Reject atlas collisions and out-of-bounds slots',()=>{
 const image=decode(twoPixels(1)),used=new Uint8Array(2);
 measure(image,rect,used,false);
 assert.throws(()=>measure(image,rect,used,false),/Overlapping/);
 assert.throws(()=>measure(image,{...rect,left:-1},new Uint8Array(2),false));
 assert.throws(()=>measure(image,{...rect,h:2},new Uint8Array(2),false));
});
test('Cursor masks cannot carry semitransparent or chromatic pixels',()=>{
 const image=decode(twoPixels(0));image.pixels[3]=40;
 assert.throws(()=>measure(image,rect,new Uint8Array(2),true),/Non-binary/);
 image.pixels[3]=255;image.pixels[0]=127;
 assert.throws(()=>measure(image,rect,new Uint8Array(2),true));
});
