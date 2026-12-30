#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-2.0-or-later
"""Run numerical DOS routines in a bounded x86 emulator and compare the native headers.

Only the specified Gold release is supported. No DOS image or game assets are
embedded. Flat data occupies the guest's low memory and code lives at its file
offset. Only self-contained arithmetic blocks and their relative calls are
executed, without external memory, files, devices or DOS services.
"""
from pathlib import Path
from collections import Counter
import argparse, hashlib, json, struct, subprocess, tempfile

HERE=Path(__file__).resolve().parent
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('game',type=Path,help='locally installed DOS HEROES2.EXE')
parser.add_argument('--source',type=Path,default=HERE.parent.parent/'engine/src/fheroes2')
parser.add_argument('--full',action='store_true',help='all 4096 states at each probability gate and range, every 144x144 map coordinate')
parser.add_argument('--output',type=Path)
parser.add_argument('--vectors',type=Path,help='save a small portable set of numerical regression vectors')
args=parser.parse_args()
b=args.game.read_bytes()
digest=hashlib.sha256(b).hexdigest()
if digest!='255a6aca4c40f32dece105a65bea9ae5b3d83fbcf41a25dd139d2f1ef19e943f':
    raise SystemExit('Unexpected DOS file digest. Offsets are specific to the Gold edition.')
code=0x74ea4
data=0x139ea4
from unicorn import Uc,UC_ARCH_X86,UC_MODE_32,UC_HOOK_CODE
from unicorn.x86_const import *
uc=Uc(UC_ARCH_X86,UC_MODE_32)
uc.mem_map(0,0x500000)
uc.mem_write(code,b[code:data])
uc.mem_write(0,b[data:])
stack=0x300000
unit=0x200000
frame=stack+0x100
state=0x316ec
def dword(addr,value): uc.mem_write(addr,struct.pack('<I',value&0xffffffff))
def value(addr): return int.from_bytes(uc.mem_read(addr,4),'little')
def reg(key,val): uc.reg_write(key,val)
hooked=set()
stop_at=0
def on_branch(m,pc,*a):
    if pc in stop_at: m.emu_stop()
def run(start,end,alt=None):
    global stop_at
    stop_at=(alt,end)
    for target in stop_at:
        if target and target not in hooked:
            uc.hook_add(UC_HOOK_CODE,on_branch,begin=target,end=target)
            hooked.add(target)
    reg(UC_X86_REG_ESP,stack)
    reg(UC_X86_REG_FPCW,0x37f)
    try: uc.emu_start(start,end,count=1000000)
    except Exception:
        print("CPU",hex(uc.reg_read(UC_X86_REG_EIP)),len(cases),hex(start),hex(end))
        raise
    assert uc.reg_read(UC_X86_REG_EIP) in (end,alt),hex(uc.reg_read(UC_X86_REG_EIP))
    return uc.reg_read(UC_X86_REG_EIP)==end

cases=[]
expected=[]
labels=[]
checks=Counter()
sample={}
movement={}
procs=Counter()
def case(label,cmd,initial,params,result):
    inputs=list(params)+[0]*(4-len(params))
    row=' '.join(map(str,[cmd,initial]+inputs))
    cases.append(row)
    expected.append((int(result),value(state)))
    labels.append(label)
    checks[label]+=1
    sample.setdefault(label,[row,int(result),value(state)])
    if cmd in ('genie','proc','luck','morale','resist'):
        procs[f'{label} {params}']+=int(result!=0)
def eax(): return uc.reg_read(UC_X86_REG_EAX)
def init(seed):
    dword(state,seed)
    reg(UC_X86_REG_EBP,frame)
    reg(UC_X86_REG_EAX,unit)

dword(frame-0xc,unit)
dword(frame-0x10,unit)
coords=range(144) if args.full else (0,1,12,35,72,108,143)
for x in coords:
    for y in coords:
        dword(stack+0x24,x)
        dword(stack+0x28,y)
        run(0x9383b,0x9385d)
        case('battle tile','seed',0,(x,y),value(state))
seeds=range(4096) if args.full else range(0,4096,71)
for a,z in [(1,24),(1,12),(1,4),(1,100),(1,99),(1,5),(2,5),(3,7),(2,3),(0,24),(0,116),(5,5),(9,3),(0,100),(50,100)]:
    for i in seeds:
        dword(state,i)
        dword(stack,0x400000)
        reg(UC_X86_REG_EAX,a)
        reg(UC_X86_REG_EDX,z)
        run(0xfab66,0x400000)
        case('bounded RNG','draw',i,(a,z),eax())

for i in seeds:
    for level in range(-3,4):
        init(i)
        dword(unit+0xf6,level)
        dword(unit+0xb6,0)
        run(0x9af72,0x9afd0)
        case('luck','luck',i,(level,),int.from_bytes(uc.mem_read(unit+0xb6,4),'little',signed=True))
        if level>0:
            init(i)
            reg(UC_X86_REG_EDI,unit)
            dword(unit+0xf2,level)
            case('morale positive','morale',i,(level,1),run(0x952ce,0x952e9,0x953ae))
        elif level<0:
            for human in (0,1):
                init(i)
                reg(UC_X86_REG_EBX,-level)
                reg(UC_X86_REG_ECX,0)
                dword(unit+0x3527,human)
                case('morale negative','morale',i,(level,human),-int(run(0x95427,0x95463,0x953d3)))
    for name,threshold,begin,yes,no in (
        ('cyclops',20,0x9a55d,0x9a571,0x9a59b),
        ('unicorn',20,0x9a5e1,0x9a5f9,0x9a7b4),
        ('medusa',20,0x9a61c,0x9a634,0x9a7b4),
        ('mummy',20,0x9a657,0x9a688,0x9a66b),
        ('royal mummy',30,0x9a670,0x9a688,0x9a7b4),
        ('archmage',20,0x9a6ab,0x9a6c3,0x9a7b4),
    ):
        init(i)
        case(name,'proc',i,(threshold,),run(begin,yes,no))
    init(i)
    case('genie','genie',i,(),run(0x9b3f3,0x9b407,0x9b437))
    for resist in (0,25,100):
        init(i)
        dword(stack,100-resist)
        run(0x9d949,0x9d963)
        case('spell resistance','resist',i,(resist,),1-eax())

# Ground mobility uses the slowest member of a five-slot army. On water
# the same slots are ignored. No items, lighthouses or AI bonuses here.
uc.mem_write(unit,b'\x00'*0x500)
uc.mem_write(unit+3,b'\xff')
for monster in range(66):
    speed=b[1461340+26*monster+11]
    uc.mem_write(unit+0x65,bytes([monster])+b'\xff'*4)
    for water,bonuses in enumerate(((0,10,20,30),(0,33,66,100))):
        for level,bonus in enumerate(bonuses):
            init(0)
            uc.mem_write(unit+0xe3,bytes([water<<7]))
            uc.mem_write(unit+0x76,bytes([level]))
            uc.mem_write(unit+0x79,bytes([level]))
            run(0xb7172,0xb72f9)
            base=1500 if water else 800+100*speed
            case('Navigation' if water else 'Logistics','move',0,(base,bonus),eax())
            movement.setdefault('sea' if water else str(base),{})[bonus]=eax()

# Raw random rolls for all 66 creature ranges. The second block continues
# the same DOS frame through attack/defence, luck and damage rounding.
uc.mem_write(unit,b'\x00'*0x500)
victim=unit+0x400
dword(0x3ad88,unit+0x1000)
dword(stack+0x24,0)
dword(stack+0x28,0)
for m in range(66):
    low,high=b[1461340+m*26+14:1461340+m*26+16]
    for amount in (1,2,17,101):
        for effect in range(3):
            seed=m*100+amount
            init(seed)
            reg(UC_X86_REG_ESI,unit)
            dword(unit+0x96,amount)
            uc.mem_write(unit+0xc8,bytes([low,high]))
            uc.mem_write(unit+0x10d,bytes([effect==1,effect==2]))
            run(0x9b154,0x9b1c2)
            raw=int(struct.unpack('<f',uc.mem_read(stack+12,4))[0])
            case('stack totals','stack',seed,(low,high,amount,effect),raw)
            for luck in (-1,0,1):
                diff=(seed+luck+effect)%51-25
                init(seed)
                reg(UC_X86_REG_ESI,unit)
                reg(UC_X86_REG_EDI,victim)
                dword(unit+0xb6,luck)
                uc.mem_write(unit+0xc6,bytes([25+diff]))
                uc.mem_write(victim+0xc7,bytes([25]))
                uc.mem_write(stack+12,struct.pack('<f',raw))
                run(0x9b1c2,0x9b446)
                case('neutral melee hit','hit',seed,(raw,diff,luck),value(stack+8))


# Keep the geometry and random branches intact. Skip loading the art file
# after a successful placement. No guest file IO is ever performed.
def skip_picture(machine,pc,*_):
    objects[value(stack+0x30)]=machine.reg_read(UC_X86_REG_EBP)
    machine.reg_write(UC_X86_REG_EIP,0x96b09)
pic=uc.hook_add(UC_HOOK_CODE,skip_picture,begin=0x96ad8,end=0x96ad8)
for terrain in range(10):
    for seed in (range(0,4096,47) if args.full else (0,1,112,490,1535)):
        init(seed)
        objects={}
        uc.mem_write(unit,b'\0'*0x3800)
        uc.mem_write(stack,b'\0'*0x40)
        dword(unit+0x31de,terrain)
        reg(UC_X86_REG_ESI,unit)
        run(0x968c2,0x968ba)
        cover=value(unit+0x31f2)
        tiles=uc.mem_read(unit+0x522,117*98)
        fingerprint=cover
        for y in range(9):
            for x in range(1,12):
                tile=13*y+x
                status=128+objects[tile] if tile in objects else 64 if tiles[tile*98] else 0
                fingerprint=(fingerprint*257+status)%2147483647
        case('field layout','field',seed,(terrain,),fingerprint)
uc.hook_del(pic)

with tempfile.TemporaryDirectory() as folder:
    driver=Path(folder)/'rules-driver'
    subprocess.run(['c++','-std=c++17','-O2','-Wall','-Wextra','-Werror','-I',args.source,HERE/'driver.cpp','-o',driver],check=True)
    actual=subprocess.run([driver],input='\n'.join(cases)+'\n',capture_output=True,check=True,text=True).stdout.splitlines()
if len(actual)!=len(expected): raise SystemExit('test driver did not return every case')
errors=Counter()
first={}
for label,row,line,observed in zip(labels,cases,actual,expected):
    result=tuple(map(int,line.split()))
    if result!=observed:
        errors[label]+=1
        first.setdefault(label,{'input':row,'DOS':observed,'engine':result})
report={'release_sha256':digest,'full':args.full,'comparison':'DOS x86 emulation vs native independent C++ header functions',
        'checks':checks,'total':len(cases),'failed':sum(errors.values()),'mismatch_totals':errors,'first_mismatch':first,
        'examples_input_result_finalstate':sample,'triggered_over_seed_set':procs,'movement_by_base_and_bonus':movement}
if args.vectors and not errors:
    vectors={}
    for label,row,observed in zip(labels,cases,expected):
        cmd,seed,a,z,c,d=row.split()
        if cmd in ('luck','morale','genie','resist','proc'):
            key=(cmd,a,z,observed[0])
        elif cmd=='draw':
            key=(cmd,a,z,seed)
            if int(seed) not in (0,1,173,4095): continue
        elif cmd=='move': key=(cmd,a,z)
        elif cmd=='field': key=(cmd,a)
        elif cmd=='seed':
            if int(a) not in (0,1,143) or int(z) not in (0,1,143): continue
            key=(cmd,a,z)
        elif cmd=='hit': key=(cmd,z,c)
        elif cmd=='stack':
            # Only synthetic stack parameters. No roster or names are exported.
            if (a,z) not in (('1','1'),('2','3'),('3','5')): continue
            key=(cmd,a,z,c,d)
        else: continue
        vectors.setdefault(key,[row,*observed])
    args.vectors.write_text(''.join(f'{row} {result} {state}\n' for row,result,state in vectors.values()))
if args.output: args.output.write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps({k:report[k] for k in ('checks','total','failed','first_mismatch')},indent=2))
raise SystemExit(bool(errors))
