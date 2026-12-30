"""Prepare an isolated test build. Invoke with a checkout and a fresh scratch directory."""
from pathlib import Path
import argparse, shutil, subprocess, os, re

here=Path(__file__).resolve().parent
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('root',type=Path)
parser.add_argument('scratch',type=Path)
args=parser.parse_args()
root=args.root.resolve()
dst=args.scratch.resolve()
if dst==root or dst in root.parents or (root/'engine') in dst.parents or (root/'docs') in dst.parents:
    raise SystemExit('Use a separate scratch directory.')
for tree in ['engine','docs']:
    if not (dst/tree).exists(): shutil.copytree(root/tree,dst/tree)
(dst/'tools').mkdir(exist_ok=True)
shutil.copyfile(root/'tools/rebuild.py',dst/'tools/rebuild.py')
base=Path('engine/src')
def edit(name, changes, funcs=()):
    ref=base/name
    s=(root/ref).read_text()
    for key,new in changes:
        assert s.count(key)==1,(key,s.count(key))
        s=s.replace(key,new)
    for func,code in funcs:
        key=s.index('\n{',s.index(func))+2
        s=s[:key]+'\n    if (actorTestActive) { '+code+' }'+s[key:]
    out=dst/ref
    s='extern bool actorTestActive;\n'+s
    if out.read_text()!=s: out.write_text(s)
battle='fheroes2/battle/'
edit(battle+'battle_arena.cpp',[
('namespace\n{','\n'+(here/'commands.inc').read_text()+'\nnamespace\n{'),
('    else {\n        // The cover and smaller obstacles','    else if (actorTestActive) { actorTestFormation(*this); actorTestObstacles(board); }\n    else {\n        // The cover and smaller obstacles'),
('while ( Mixer::isPlaying( -1 ) && le.HandleEvents() )','while ( !actorTestActive && Mixer::isPlaying( -1 ) && le.HandleEvents() )'),
('            if ( ( _currentUnit->GetCurrentControl() & CONTROL_AI )','            if (actorTestActive) actorTestOrders(*this,*_currentUnit,actions);\n            else if ( ( _currentUnit->GetCurrentControl() & CONTROL_AI )')])
edit(battle+'battle_only.cpp',[
('namespace\n{','void runActorTests( Army &, Army & );\nnamespace\n{'),
('    _backupCompleted = true;','''    _backupCompleted = true;
    conf.setBattleAutoResolve(false);
    conf.SetSoundVolume(0);
    conf.SetMusicVolume(0);
    conf.SetBattleSpeed(10);
    runActorTests(armyInfo[0].hero->GetArmy(),armyInfo[1].monster);''')])
edit(battle+'battle_interface.cpp',[
('    fheroes2::fadeInDisplay( _background->activeArea(), !isDefaultScreenSize );','    if (actorTestActive) display.render(); else fheroes2::fadeInDisplay( _background->activeArea(), !isDefaultScreenSize );')])
edit(battle+'battle_animation.cpp',[],[('bool RandomizedDelay::checkDelay()', 'extern bool actorTestIdle; return actorTestIdle;')])
edit('fheroes2/game/game_delays.cpp',[],[('bool Game::'+f+'(', 'return '+value+';') for f,value in [
('validateCustomAnimationDelay','true'),('validateAnimationDelay','true'),('hasEveryDelayPassed','true'),
('isDelayNeeded','false'),('isCustomDelayNeeded','false')]])
edit('engine/localevent.cpp',[],[('bool LocalEvent::HandleEvents(', 'return true;')])
if os.getenv('SKIP_PRESENT'):
    edit('engine/screen.cpp',[('        Rect temp( roi );','        if (actorTestActive) return;\n        Rect temp( roi );')])
else:
    screen=base/'engine/screen.cpp'
    if (root/screen).read_bytes() != (dst/screen).read_bytes():
        shutil.copyfile(root/screen,dst/screen)
subprocess.run([os.getenv('PYTHON','python3'),'tools/rebuild.py'],cwd=dst,check=True)
