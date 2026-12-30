// A complete rewrite of the directory and payload area ensures replaced data
// never survives as padding. Entries keep their identifiers and original order.
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const sum=b=>createHash('sha256').update(b).digest('hex');
function filenameId(key){
 let hash=0,total=0;
 for(const letter of [...key.toUpperCase()].reverse()){
   const c=letter.charCodeAt(0);
   total+=c;hash=((hash<<5)+(hash>>>25)+total+c)>>>0;
 }
 return hash;
}
function unpack(src){
 const n=src.readUInt16LE(0),offset=src.length-15*n;
 const result=new Map();
 for(let k=0;k<n;k++){
   const key=src.subarray(offset+15*k,offset+15*(k+1)).toString('ascii').split('\0')[0];
   assert(!result.has(key),key);
   const h=2+12*k,check=src.readUInt32LE(h),p=src.readUInt32LE(h+4),size=src.readUInt32LE(h+8);
   assert.equal(check,filenameId(key),key);
   assert((p>=2+n*12||!size)&&p+size<=offset,key);
   result.set(key,src.subarray(p,p+size));
 }
 return result;
}
function pack(files){
 const n=files.size,head=Buffer.alloc(2+12*n),names=Buffer.alloc(n*15);
 head.writeUInt16LE(n);let pos=head.length,i=0;
 for(const [key,data] of files){
  const start=2+i*12;
  assert(key.length<=15);names.write(key,i*15,'ascii');
  head.writeUInt32LE(filenameId(key),start);
  head.writeUInt32LE(pos,start+4);head.writeUInt32LE(data.length,start+8);
  pos+=data.length;i++;
 }
 return Buffer.concat([head,...files.values(),names]);
}
function parse(src){
 const n=src.readUInt16LE(0),size=src.readUInt32LE(2);
 assert.equal(size+6,src.length);
 return Array.from({length:n},(_,k)=>{
   const p=6+k*13,x=src.readInt16LE(p),y=src.readInt16LE(p+2),w=src.readUInt16LE(p+4),h=src.readUInt16LE(p+6),flags=src[p+8];
   const start=6+src.readUInt32LE(p+9),end=k+1<n?6+src.readUInt32LE(p+22):size+6;
   assert(start>=6+n*13&&end>start&&end<=src.length);
   assert(!(flags&32),'Unexpected monochrome record');
   return {x,y,w,h,flags,stream:src.subarray(start,end)};
 });
}
const transparent=255;
function encode(w,h,pixels){
 assert.equal(w*h,pixels.length);
 const out=[];
 for(let j=0;j<h;j++){
  const row=j*w,end=row+w;let i=row;
  while(i<end){
   const c=pixels[i];let n=1;
   while(i+n<end&&pixels[i+n]===c&&n<255)n++;
   if(c===transparent){n=Math.min(63,n);out.push(128+n)}
   else if(c>=2&&c<=5){out.push(192,64+(c-2)*4,n)}
   else if(n>=3){if(n<64)out.push(192+n,c);else out.push(193,n,c)}
   else{
    n=1;
    while(n<127&&i+n<end){
      const p=i+n,q=pixels[p];
      if(q===transparent||q<10||(p+2<end&&q===pixels[p+1]&&q===pixels[p+2]))break;
      n++;
    }
    out.push(n);for(let q=0;q<n;q++)out.push(pixels[i+q]);
   }
   i+=n;
  }
  if(j+1<h)out.push(0);
 }
 out.push(128);return Buffer.from(out);
}
function decode(frame){
 const {w,h,stream:s}=frame;
 const out=Buffer.alloc(w*h,transparent);let p=0,x=0,y=0;
 function run(count,value){assert(count>0&&x+count<=w&&y<h);if(value!==undefined)out.fill(value,w*y+x,w*y+x+count);x+=count}
 while(p<s.length){
  const code=s[p++];
  if(code===128){assert(p===s.length);assert(y===h-1&&x===w);return out}
  if(code===0){assert(x===w);x=0;y++;continue}
  if(code<128){assert(p+code<=s.length);for(let n=0;n<code;n++)run(1,s[p++]);continue}
  if(code<192){run(code-128);continue}
  if(code===192){const mode=s[p++],n=(mode&3)||s[p++];assert(mode&64);run(n,2+((mode&60)>>2));continue}
  const count=code===193?s[p++]:code-192;run(count,s[p++]);
 }
 throw Error('Missing ICN terminator');
}
function make(records,images){
 assert.equal(records.length,images.length);
 const header=Buffer.alloc(6+13*records.length);header.writeUInt16LE(records.length);
 const payload=[];let next=header.length-6;
 for(const [i,{x,y,w,h,flags}] of records.entries()){
  const p=6+13*i;header.writeInt16LE(x,p);header.writeInt16LE(y,p+2);
  header.writeUInt16LE(w,p+4);header.writeUInt16LE(h,p+6);header[p+8]=flags;header.writeUInt32LE(next,p+9);
  const stream=encode(w,h,images[i]);payload.push(stream);next+=stream.length;
 }
 header.writeUInt32LE(next,2);return Buffer.concat([header,...payload]);
}
function palette(data){
 assert.equal(data.length,768);
 const rgb=Array.from({length:256},(_,i)=>[data[i*3]*4,data[i*3+1]*4,data[i*3+2]*4]);
 // Match the engine's non-cycling copies of water and lava shades.
 [231,232,233,235,214,215,216,217].forEach((src,i)=>rgb[246+i]=rgb[src]);
 return rgb;
}
module.exports={parse,pack,unpack,decode,make,palette,sum,transparent};

