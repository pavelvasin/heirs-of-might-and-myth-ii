// Compiled only into a private QA copy of battle_arena.cpp.
// This is an input source. It never changes a pose or requests an animation.
#include <emscripten.h>
#include "bin_info.h"

bool actorTestActive = false;
bool actorTestIdle = false;

namespace {
 int actorTestScenario = -1;
 int actorTestSubject = -1;
 int actorTestTarget = -1;
 int actorTestDestination = -1;
 int actorTestIssuer = -1;
 int actorTestOrder = 0;
 int actorTestSeed = 0;

 void actorTestFormation( Battle::Arena & field )
 {
    using namespace Battle;
    auto & l = field.getAttackingForce().getUnits();
    auto & r = field.getDefendingForce().getUnits();
    Unit *a = l.front(), *d = r.front();
    const int test = actorTestScenario;
    actorTestOrder = 0;
    actorTestIssuer = a->GetUID();
    actorTestTarget = d->GetUID();
    actorTestDestination = -1;
    int origin = 48;
    int target = 49;
    const CellDirection dir = test % 3 == 1 ? CellDirection::TOP_RIGHT : test % 3 == 2 ? CellDirection::RIGHT : CellDirection::BOTTOM_RIGHT;
    if (test == 0 || test == 12) {
        origin = 45;
        target = 53;
        actorTestDestination = origin + ( test == 12 ? 1 : std::min<int>(a->GetSpeed(), 6) );
    }
    else if (test >= 4 && test <= 6) {
        origin = 47;
        target = 7 + 44 * (test - 4);
    }
    else if (test == 10 || test == 13) {
        actorTestIssuer = d->GetUID();
        actorTestTarget = a->GetUID();
    }
    else if (test != 11) {
        target = Board::GetIndexDirection(origin, dir);
    }
    a->SetPosition(origin);
    d->SetPosition(target);
    if(test>=7 && test<=9)r.at(1)->SetPosition(Board::GetIndexDirection(target,dir));
    EM_ASM({window.fight.formation($0,$1,$2,$3,$4,$5,$6,$7,$8,$9)}, actorTestSubject,test,origin,target,
        a->GetCount(),d->GetCount(),actorTestDestination,actorTestSeed,a->GetMonster().GetID()-Monster::PEASANT,d->GetMonster().GetID()-Monster::PEASANT);
 }

 template<typename T> void actorTestObstacles( T & cells )
 {
    // Choose two out-of-route obstacles in each formation. Apply the same
    // two-cell occupancy as heirs_field.h. No cover occupies the middle.
    constexpr bool wide[] = { false,false,false,false,true,true,false,true,false,false,false,true,false,false,true,true,
                              false,true,true,true,true,false,true,false,false,true,false,false,false,false,true,true };
    const int k = (actorTestSubject + actorTestScenario) % 32;
    for ( const int pos : {24,79} ) {
        const int id = pos == 24 ? k : (k + 16) % 32;
        cells[pos].SetObject( 0x80 + id );
        if ( wide[id] ) cells[pos+1].SetObject(0x40);
        EM_ASM({window.fight.obstacle($0,$1)},pos,id);
    }
 }
 void actorTestOrders( Battle::Arena & field, Battle::Unit & current, Battle::Actions & orders )
 {
    using namespace Battle;
    const int uid = current.GetUID();
    if ( uid != actorTestIssuer || actorTestOrder != 0 || actorTestScenario == 11 ) {
        orders.emplace_back(Command::SKIP, current.GetUID());
        return;
    }
    if(actorTestDestination >= 0){
        orders.emplace_back(Command::MOVE, current.GetUID(), actorTestDestination);
        actorTestOrder = 1;
    }
    else {
        Unit *enemy = field.GetTroopUID(actorTestTarget);
        orders.emplace_back(Command::ATTACK, current.GetUID(), enemy->GetUID(), -1, enemy->GetHeadIndex(), -1);
        actorTestOrder = 2;
    }
    EM_ASM({window.fight.command($0,$1,$2)},uid,actorTestOrder,actorTestTarget);
 }
}

void runActorTests( Army & left, Army & right )
{
    actorTestActive = true;
    // Read the engine's post-correction sequence table without ever writing to it.
    for ( int species = 0; species < 66; ++species ) {
        const auto meta = Bin_Info::GetMonsterInfo( Monster::PEASANT + species );
        for ( size_t k = 0; k < meta.animationFrames.size(); ++k ) {
            const auto & frames = meta.animationFrames[k];
            EM_ASM({
                const pos = $2 >> 2;
                window.fight.track($0,$1,Array.from(HEAP32.subarray(pos, pos + $3)),$4);
            }, species, k, frames.data(), frames.size(), meta.idleAnimationCount);
        }
    }
    for(;;){
        const int job = EM_ASM_INT({return window.fight.next()});
        if(job < 0)break;
        const int id=job%100, test=(job/100)%100;
        actorTestScenario = test;
        actorTestSubject = id;
        actorTestIdle = test == 11;
        Monster subject( Monster::PEASANT + id );
        if ( test >= 4 && test <= 6 && !subject.isArchers() ) continue;
        if ( test >= 7 && test <= 9 && !subject.isDoubleCellAttack() ) continue;
        actorTestSeed = 1000367 + job;
        left.Reset(); right.Reset();
        left.GetTroop(0)->Set(subject,test==10 ? 1 : 200);
        right.GetTroop(0)->Set(Monster(test==10 ? Monster::TITAN : test==13 ? Monster::PEASANT : Monster::EARTH_ELEMENT),
                               test==10 ? 2000 : test==13 ? 1 : 1500);
        if(test>=7 && test<=9)right.GetTroop(1)->Set(Monster(Monster::IRON_GOLEM),1500);
        Rand::CombatRoll generator(actorTestSeed);
        {
            Battle::Arena field(left,right,1,true,generator);
            // Low morale can consume a turn, e.g. against a bone dragon.
            for (int k=0;k<5 && field.BattleValid() && !actorTestOrder;++k) {
                field.Turns();
                if (test==11) break;
            }
            if(test==11){
                for(int tick=0;tick<1600;++tick){
                    // RedrawArmies runs the normal randomized idle scheduler.
                    Battle::Arena::GetInterface()->Redraw();
                    if(tick%8==7 && EM_ASM_INT({return window.fight.idleDone($0)?1:0;},id))break;
                }
            }
            if ( test == 2 ) {
                EM_ASM({window.frameCaptured=false;console.log("SAMPLE "+$0)},id);
                for(int j=0;j<180 && !EM_ASM_INT({ return window.frameCaptured ? 1:0; }); ++j) emscripten_sleep(30);
            }
            EM_ASM({window.fight.finish($0,$1,$2)},actorTestOrder,field.getAttackingForce().getUnits().front()->GetCount(),
                field.getDefendingForce().getUnits().front()->GetCount());
        }
        if(id%4==3)emscripten_sleep(1);
    }
    EM_ASM({window.fight.complete()});
    while(actorTestActive)emscripten_sleep(100);
}
