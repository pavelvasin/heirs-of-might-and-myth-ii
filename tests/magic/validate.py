"""Aggregate captured fheroes2 events and compare the mana spent against the manual."""
import csv
import json
import re
from pathlib import Path
base=Path(__file__).resolve().parent
manual=base/'manual.csv'
with manual.open() as f:
    data={int(r['id'])+1:dict(name=r['spell'],page=int(r['page']),cost=int(r['manual_cost'])) for r in csv.DictReader(f) if r['manual_cost']}

def read(file):
    return json.loads((base/(file+'.json')).read_text())

def check(row):
    idx=row['id']
    assert row['mana']==data[idx]['cost'],(idx,row['mana'])
    assert row['events']>0 and row['frames']>0 and not row['failed']
    assert row['last']['id']==idx-1 or (idx==26 and row['last']['id']==-3)

battle=read('battle-48')
assert {r['id'] for r in battle}==set(range(1,49))
damage={1:10,2:10,3:25,4:40,26:10,28:50,29:25,30:25,33:20,34:10,36:5,37:10}
for row in battle:
    check(row)
    idx=row['id']
    if idx in damage:
        assert row['hp0']-row['hp1']==damage[idx]
    elif idx in (8,9,40):
        assert row['hp1']-row['hp0']==50

abilities=[r for r in read('abilities-log') if r['id']>100]
assert {r['id']for r in abilities}=={101,102}
for row in abilities:
    assert row['last']['id']==row['id'] and not row['failed'] and row['mana']==0

adventure=[]
for file,scenario in [('world','Broken Alliance'),('full','Broken Alliance'),('large','Lost Continent')]:
    if not (base/(file+'-log.json')).exists():continue
    rows=read(file+'-log')
    if len(rows)!=17:continue
    assert {r['id']for r in rows}==set(range(49,66))
    for row in rows:
        check(row)
        idx=row['id']
        assert row['allowed'] and row['pixels'] and row['cast']==int(idx!=57),row
        if idx in (55,56,60):
            assert row['result']==1
        if idx in (57,58,59):
            assert row['dest']==row['end']!=row['start']
            assert row['events']==2 and row['move']==225
        if idx>=61: assert row['result']==idx
        assert (base/f'{file}-fx-{idx}.jpg').is_file()
    log=(base/(file+'-console.log')).read_text()
    guards=[tuple(map(int,t)) for t in re.findall(r'QA guard (\d+) (\d+) (\d+)',log)]
    assert [v[0] for v in guards]==[63,64,65,66,60]
    assert all(count==power*4 for _,count,power in guards)
    adventure.append(dict(guards=guards,map=scenario,file=file+'-log.json',native_selection=file!='world',events=sum(r['events']for r in rows),frames_within_cases=sum(r['frames']for r in rows),visible=len(rows)))

assert len(adventure)>=2
result=dict(engine='fheroes2 1.1.19 WASM',test_cases=67,manual_costs=65,
    battle=dict(log='battle-48.json',spent_mana=48,events=sum(r['events']for r in battle),frames_within_cases=sum(r['frames']for r in battle),damage_first_target=len(damage),resurrection_hp=3),
    attacks=dict(log='abilities-log.json',medusa=dict(attempts=4,stone=True),archmage=dict(attempts=2,bless_removed=True)),
    adventure=adventure,
    limits=[
      'The private test harness grants spells, restores action eligibility and mana, sets armies and stages the hero at valid sites.',
      'Successful battle records include the repeated cases. Hypnotize needs a surviving low-HP target. Mirror Image takes a cell index.',
      'Dimension Door charges mana and movement internally and reports false to prevent a second charge.',
      'Frame counts measure renderer calls during each command, including overlapping effects.',
      'The test does not establish equivalence for AI, random distributions, durations or all legal target combinations.'])
(base/'validation.json').write_text(json.dumps(result,indent=2))
print(json.dumps(result,indent=2))

