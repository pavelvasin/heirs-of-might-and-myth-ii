// A portable archive contains only game saves. Configuration, maps, storage
// paths and other browser data never cross the boundary.
window.HeirsSaves=(()=>{
 'use strict';
 const dir='/storage/.fheroes2/files/save',suffix=/\.sav[chm]?$/i;
 const MiB=1024*1024,limit=64*MiB,maxFile=12*MiB,maxFiles=1000;
 const encoder=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true});
 const requireValid=ok=>{if(!ok)throw Error('Invalid save archive')};
 const validName=name=>suffix.test(name)&&!/[\\/:*?"<>|\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(name)&&
  !name.startsWith('.')&&name.trim()===name&&encoder.encode(name).length<=255;
 const norm=s=>s.normalize('NFC').toLowerCase();
 const view=a=>new DataView(a.buffer,a.byteOffset,a.byteLength);
 function list(){
  const fs=Module.FS;
  let entries;
  try{entries=fs.readdir(dir)}catch(e){if(e.errno===44)return [];throw e}
  return entries.filter(name=>validName(name)&&fs.isFile(fs.lstat(dir+'/'+name).mode))
   .map(name=>({name,size:fs.stat(dir+'/'+name).size,time:+fs.stat(dir+'/'+name).mtime})).sort((a,b)=>b.time-a.time)
 }
 // Big-endian HeaderSAV and Maps::FileInfo. Offsets follow game_io.cpp,
 // maps_fileinfo.cpp and the supported range in save_format_version.h.
 function header(data,name){
  const v=view(data),version=v.getUint16(11);
  requireValid(v.getUint16(0)===0xff03&&v.getUint32(2)===5&&version>=10010&&version<=10036&&
   decoder.decode(data.subarray(6,11))===String(version));
  let at=15;
  function string(){const size=v.getUint32(at);at+=4+size;requireValid(at<=data.length)}
  string();string();string();
  const players=v.getUint8(at+5);
  requireValid(players<=6);
  at+=6+2*players+37;
  if(version>=10024)at++;
  if(version>=10033)string();
  const mode=v.getUint32(at);at+=4;
  const ext=mode&1?'.sav':mode&2?'.savc':mode&4?'.savh':'.savm';
  requireValid((mode&15)&&name.toLowerCase().endsWith(ext));
  const size=v.getUint32(at),packed=v.getUint32(at+4);
  requireValid(size>2&&size<=32*MiB&&packed>0&&at+12+packed===data.length&&v.getUint32(at+8)===0);
  return {size,body:data.subarray(at+12)}
 }
 // Never inflate unbounded data. The inner zlib stream also covers single
 // native .sav files, which have no outer archive checksum.
 async function inflate(blob,format,bound){
  const reader=blob.stream().pipeThrough(new DecompressionStream(format)).getReader();
  const chunks=[];let bytes=0;
  try{
   for(;;){
    const {done,value}=await reader.read();if(done)break;
    bytes+=value.length;requireValid(bytes<=bound);chunks.push(value)
   }
  }finally{await reader.cancel().catch(()=>{})}
  return new Uint8Array(await new Blob(chunks).arrayBuffer())
 }
 // Version 1: gzip with fixed signature and repeated [name length, file
 // length, UTF-8 name, raw bytes]. No paths or executable content.
 const magic='Heirs II saves\n1\n';
 function checkSize(files){
  requireValid(files.length>0&&files.length<=maxFiles&&files.every(f=>f.size>0&&f.size<=maxFile)&&
   files.reduce((n,f)=>n+6+encoder.encode(f.name).length+f.size,magic.length)<=limit)
 }
 async function pack(files){
  checkSize(files);
  const parts=[magic];
  for(const {name,size} of files){
   const encoded=encoder.encode(name),data=Module.FS.readFile(dir+'/'+name);
   requireValid(data.length===size);
   const entry=new DataView(new ArrayBuffer(6));entry.setUint16(0,encoded.length);entry.setUint32(2,size);
   parts.push(entry,encoded,data)
  }
  return new Response(new Blob(parts).stream().pipeThrough(new CompressionStream('gzip'))).blob()
 }
 async function unpack(file){
  requireValid(file.size>0&&file.size<=limit+MiB);
  const files=[];
  if(suffix.test(file.name)){
   requireValid(validName(file.name)&&file.size<=maxFile);
   files.push({name:file.name,data:new Uint8Array(await file.arrayBuffer())})
  }else{
   const bytes=await inflate(file,'gzip',limit),v=view(bytes);
   requireValid(decoder.decode(bytes.subarray(0,magic.length))===magic);
   for(let at=magic.length;at<bytes.length;){
    const n=v.getUint16(at),size=v.getUint32(at+2);at+=6;
    requireValid(n<=255&&size>0&&size<=maxFile&&at+n+size<=bytes.length&&files.length<maxFiles);
    const name=decoder.decode(bytes.subarray(at,at+n));at+=n;
    requireValid(validName(name));
    files.push({name,data:bytes.subarray(at,at+size)});at+=size
   }
  }
  requireValid(files.length);
  let total=0;
  for(const f of files){
   const {size,body}=header(f.data,f.name);
   total+=size;requireValid(total<=512*MiB);
   const game=await inflate(new Blob([body]),'deflate',size);
   requireValid(game.length===size&&view(game).getUint16(size-2)===0xff03)
  }
  return files
 }
 function plan(files){
  const here=list(),names=new Set(here.map(f=>norm(f.name))),sizes=new Map();
  function include(n,f){if(!sizes.has(n))sizes.set(n,[]);sizes.get(n).push(f)}
  for(const f of here)include(f.size,f);
  return files.map(({name,data})=>{
   const equal=(sizes.get(data.length)||[]).find(f=>{
    const other=f.data||Module.FS.readFile(dir+'/'+f.name);
    return data.every((b,i)=>b===other[i])
   });
   if(equal)return {name:equal.name,duplicate:true};
   const ext=name.match(suffix)[0],stem=name.slice(0,-ext.length);
   let target=stem+ext.toLowerCase();
   for(let n=2;names.has(norm(target));n++){
    const end='_'+n+ext.toLowerCase();
    let base=stem;
    while(encoder.encode(base+end).length>255)base=Array.from(base).slice(0,-1).join('');
    target=base+end
   }
   names.add(norm(target));
   const f={name:target,data,renamed:norm(name)!==norm(target)};
   include(data.length,f);return f
  })
 }
 async function write(files){
  const fs=Module.FS,created=[];
  try{
   fs.mkdirTree(dir);
   const taken=new Set(fs.readdir(dir).map(norm));
   for(const f of files){
    if(f.duplicate)continue;
    const path=dir+'/'+f.name;
    // The existence check and write run in one synchronous turn on MEMFS.
    requireValid(!taken.has(norm(f.name)));
    taken.add(norm(f.name));created.push(path);fs.writeFile(path,f.data)
   }
   if(Gold.persistent)await Gold.sync();
   return created.length
  }catch(e){
   for(const path of created)try{fs.unlink(path)}catch{}
   if(Gold.persistent)await Gold.sync().catch(()=>{});
   throw e
  }
 }
 const dialog=document.getElementById('scroll'),entry=document.getElementById('saves');
 const L=tr;
 entry.textContent=L('Saves','Сохранения');entry.onclick=open;
 // Keep SDL and the campaign picker from handling the same key.
 for(const type of ['keydown','keyup','keypress'])window.addEventListener(type,e=>{
  if(dialog.open)e.stopImmediatePropagation()
 },true);
 const make=(tag,parent,label,cls='')=>{
  const el=document.createElement(tag);el.className=cls;el.textContent=label;parent.append(el);return el
 };
 function open(){
  const slots=list();
  Gold.show('<section id="transfer" aria-labelledby="transfer-title"></section>');
  const box=document.getElementById('transfer');
  const title=make('h2',box,L('Transfer saves','Перенос сохранений'));title.id='transfer-title';
  const urls=[],url=blob=>{const u=URL.createObjectURL(blob);urls.push(u);return u};
  const bar=make('div',box,'','save-actions');
  const download=make('a',bar,L('Download all','Скачать все'));
  const choose=make('button',bar,L('Import file','Выбрать файл'));
  const input=make('input',box,'');input.type='file';input.hidden=true;input.accept='.heirs,.sav,.savc,.savh,.savm';
  const hint=make('p',box,Gold.playing?
    L('Save your turn on the map with S first. Only saved games travel.','Сначала сохраните ход клавишей S на карте. В файл попадут только записанные партии.'):
    L('Download the file here, then open Saves in another browser and import it.','Скачайте файл здесь. В другом браузере откройте «Сохранения» и выберите этот файл.'));
  const status=make('small',box,'','save-status');status.setAttribute('role','status');
  const rows=make('div',box,'','save-list');
  const actions=make('div',box,'','save-confirm');
  const session=L('Storage is unavailable. Imported games will last only until this page closes.','Хранилище недоступно. Импортированные партии останутся только до закрытия страницы.');
  let busy=false;
  const guard=e=>{if(busy)e.preventDefault()};
  const close=dialog.querySelector('.cross');
  dialog.addEventListener('cancel',guard);
  function dispose(){
   dialog.removeEventListener('cancel',guard);
   dialog.removeEventListener('close',dispose);
   box.replaceChildren();urls.forEach(u=>URL.revokeObjectURL(u))
  }
  dialog.addEventListener('close',dispose);
  function row(f,label){
   const r=make('div',rows,'');
   make('span',r,f.name);return make('small',r,label)
  }
  function reset(){dispose();open()}
  function render(){
   status.textContent=slots.length?L('In this browser · ','В этом браузере · ')+slots.length:L('No saves in this browser yet.','В этом браузере пока нет сохранений.');
   for(const f of slots){
    const info=row(f,Math.ceil(f.size/1024)+L(' KB',' КБ'));
    const link=make('a',info,L('Save file','Скачать'));
    link.download=f.name;link.href='#';
    link.onclick=()=>{if(link.getAttribute('href')==='#')link.href=url(new Blob([Module.FS.readFile(dir+'/'+f.name)]))}
   }
   if(!Gold.persistent)make('small',box,session,'save-status');
   if(!slots.length){download.hidden=true;choose.focus();return}
   download.download='Heirs-II-'+new Date().toISOString().slice(0,10)+'.heirs';
   pack(slots).then(blob=>{if(download.isConnected)download.href=url(blob)}).catch(()=>{
    download.hidden=true;
    if(box.isConnected)status.textContent=L('Download these saves individually.','Скачайте эти сохранения по отдельности.')
   })
  }
  choose.onclick=()=>input.click();
  input.onchange=async()=>{
   const file=input.files[0];if(!file)return;
   input.value='';choose.disabled=true;rows.replaceChildren();actions.replaceChildren();
   status.textContent=L('Checking save data…','Проверяю сохранения…');
   let batch;
   try{batch=plan(await unpack(file))}catch{
    status.textContent=L('Damaged or incompatible save. Nothing imported.','Файл повреждён или несовместим. Ничего не добавлено.');
    make('button',actions,L('Back','Назад')).onclick=reset;choose.disabled=false;return
   }
   if(!box.isConnected)return;
   choose.disabled=false;
   const count=batch.filter(f=>!f.duplicate).length;
   for(const f of batch)row(f,f.duplicate?L('Already here','Уже есть'):f.renamed?L('Separate copy','Копия'):L('New','Новое'));
   status.textContent=count?L('Ready to import · ','Будет добавлено · ')+count:L('All saves are already here.','Все эти партии уже есть.');
   hint.textContent=L('Existing saves stay intact. Conflicting names get a number.','Ваши сохранения останутся на месте. К совпадающим именам добавится номер.');
   const cancel=make('button',actions,L('Back','Назад'));cancel.onclick=reset;
   if(!count){cancel.focus();return}
   const accept=make('button',actions,L('Import','Добавить')+' · '+count);accept.id='save-import';accept.focus();
   accept.onclick=async()=>{
    busy=true;close.disabled=accept.disabled=cancel.disabled=choose.disabled=true;
    try{
     const added=await write(batch);
     rows.replaceChildren();actions.replaceChildren();bar.hidden=true;
     status.textContent=L('Imported · ','Добавлено · ')+added;
     hint.textContent=Gold.persistent?L('Open Load game and choose the right game mode to continue.','Откройте «Загрузить игру» и выберите нужный режим.'):session;
     const done=make('button',actions,L('Done','Готово'));done.onclick=()=>dialog.close();done.focus();
     const modes=new Set(batch.filter(f=>!f.duplicate).map(f=>f.name.match(suffix)[0].toLowerCase()));
     if(!Gold.playing&&modes.size===1&&!modes.has('.savm')){
      if(Gold.persistent)hint.textContent=L('Choose the imported save in the game list.','Выберите перенесённую партию в списке сохранений.');
      const play=make('button',actions,L('Load game','Загрузить игру'));play.id='save-load';
      play.onclick=()=>{dialog.close();Chancery.resume([...modes][0])}
     }
    }catch{
     status.textContent=L('Could not store the saves. Check free space and try again.','Запись не удалась. Проверьте свободное место и повторите.');
     accept.disabled=cancel.disabled=choose.disabled=false
    }finally{busy=false;close.disabled=false}
   }
  };
  render()
 }
 return {open}
})();
