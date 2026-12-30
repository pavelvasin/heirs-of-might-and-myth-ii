// The army rolls occupy the margins outside the logical battle surface.
// The field continues to receive all pointer and keyboard events.
window.Muster = (() => {
    let layer, last = '';
    const sky = new Image();
    sky.src = 'art/dusk.webp';
    function hide() {
        if (layer) layer.hidden = true;
        last = '';
    }
    function show(field, w, h) {
        if (!field || !window.Gold?.pref.hd || field.x < 122 || field.y < 30 ||
            w - field.x - field.width < 122) return hide();
        const alive = new Map();
        for (const a of field.actors) if (a.count && !(a.flags & 128)) alive.set(a.uid, a);
        const order = [...alive.values()].sort((a,b)=> a.uid-b.uid);
        const sig = [sky.naturalWidth,w,h,field.x,field.y,...order.flatMap(a=>[a.uid,a.id,a.count,a.flags & 560])].join('/');
        if (sig === last) return;
        last = sig;
        if (!layer) {
            layer = document.createElement('canvas');
            layer.id = 'muster';
            layer.style.cssText='display:block;position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2';
            document.getElementById('glass').before(layer);
        }
        layer.hidden = false;
        const s=3;
        if (layer.width!==w*s || layer.height!==h*s) {layer.width=w*s;layer.height=h*s;}
        const c=layer.getContext('2d');
        c.setTransform(s,0,0,s,0,0);
        c.clearRect(0,0,w,h);
        c.save();
        // The indexed troop buffer ends 37 pixels above the bottom of the
        // full window. Keep the command bar and action log visible as well.
        const {x,y,width:fw}=field, fh=h-2*y;
        c.beginPath();c.rect(0,0,w,h);c.rect(x,y,fw,fh);c.clip('evenodd');
        c.fillStyle='#081421'; c.fillRect(0,0,w,h);
        if(sky.naturalWidth)c.drawImage(sky,0,0,w,h);
        const shade=c.createLinearGradient(0,0,0,h);
        shade.addColorStop(0,'#061320b5');shade.addColorStop(.4,'#071120ce');shade.addColorStop(1,'#020919f4');
        c.fillStyle=shade;c.fillRect(0,0,w,h);
        c.lineWidth=1;c.strokeStyle='#dea852';c.strokeRect(x-1,y-1,fw+2,fh+2);
        c.strokeStyle='#9b743c';c.strokeRect(x-4,y-4,fw+8,fh+8);
        c.textAlign='center'; c.textBaseline='middle';
        function text(str,cx,cy,size,ink,max=132){
            c.font=size+'px Georgia, serif';c.fillStyle=ink;c.fillText(str,cx,cy,max);
        }
        text(window.English?'✦     FIELD OF BATTLE     ✦':'✦     ПОЛЕ БИТВЫ     ✦',w/2,y/2,14,'#f1ce87',360);
        for(let side=0;side<2;++side){
            const col=order.filter(a=>+(!!(a.flags&512))===side);
            const cx=side?(x+fw+w)/2:x/2, size=side?w-x-fw:x;
            const width=size-26;
            const label=window.English?['Attackers','Defenders']:['Атакующие','Защитники'];
            text(label[side],cx,y+8,16,'#ffdf9c');
            c.fillStyle=side?'#c56749':'#699ccd';c.fillRect(cx-width/2,y+25,width,1.6);
            const step=Math.min(93,(fh-18)/Math.max(1,col.length));
            col.forEach((a,i)=>{
                const top=y+34+step*i,focus=a.flags&48;
                c.fillStyle=focus?'#724625ce':'#071421bd';
                c.fillRect(cx-width/2,top,width,step-6);
                c.strokeStyle=focus?'#ffd58a':'#d0b07b50';c.lineWidth=focus?1.2:.7;
                c.strokeRect(cx-width/2,top,width,step-6);
                const iconH=Math.min(61,step-25);
                if(iconH>10)Actors.fit(c,a.id,Sprites.units[a.id].seq[7]?.[0]||1,cx-width*.18,top+iconH/2+2,width*.56,iconH,!!side);
                text(String(a.count),cx+width*.26,top+Math.max(0,iconH)*.5+3,Math.min(20,step*.35),'#fff2cb',width*.38);
                text(UnitNames[a.id],cx,top+step-17,Math.min(12,step*.24),'#f7e2ba',width-10);
            });
        }
        c.restore();
    }
    return { hide, show };
})();
