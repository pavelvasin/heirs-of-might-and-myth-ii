// SPDX-License-Identifier: GPL-2.0-or-later
// Real unit turns in a headless arena, using the public BattleTurn entry point.
#include "positions.h"
#include "ai_battle.h"
#include "army.h"
#include "army_troop.h"
#include "battle_arena.h"
#include "battle_army.h"
#include "battle_board.h"
#include "battle_cell.h"
#include "battle_command.h"
#include "battle_troop.h"
#include "color.h"
#include "ground.h"
#include "heirs_roll.h"
#include "players.h"
#include "settings.h"
#include "world.h"
#include <cstdio>

namespace
{
    void place( Battle::Unit * unit, const Group & group )
    {
        unit->SetPosition( group.pos );
        if ( group.status == 1 )
            unit->SetModes( Battle::SP_BLIND );
        if ( group.status == 2 )
            unit->SetModes( Battle::SP_BERSERKER );
        if ( group.status == 3 )
            unit->SetModes( Battle::CAP_MIRRORIMAGE );
        if ( group.status == 4 )
            unit->_shotsLeft = 0;
    }

    int targetOfTurn( const Position & p )
    {
        Army a, b;
        a.SetColor( PlayerColor::BLUE );
        b.SetColor( PlayerColor::RED );
        a.GetTroop( 0 )->Set( Monster( p.actor.id + 1 ), p.actor.n );
        a.GetTroop( 1 )->Set( Monster( p.ally.id + 1 ), p.ally.n );
        for ( int j = 0; j < 5; ++j )
            b.GetTroop( j )->Set( Monster( p.enemy[j].id + 1 ), p.enemy[j].n );

        Rand::CombatRoll rng( 998 );
        Battle::Arena arena( a, b, 0, false, rng );
        auto & ours = arena.getAttackingForce();
        auto & them = arena.getDefendingForce();
        for ( auto * unit : ours )
            unit->SetPosition( Battle::Position{} );
        for ( auto * unit : them )
            unit->SetPosition( Battle::Position{} );
        for ( int i = 0; i < 99; ++i )
            Battle::Board::GetCell( i )->SetObject( 0 );

        place( ours[0], p.actor );
        place( ours[1], p.ally );
        for ( int j = 0; j < 5; ++j )
            place( them[j], p.enemy[j] );

        arena._currentUnit = ours[0];
        arena._turnNumber = 1;
        Battle::Actions actions;
        AI::BattlePlanner::Get().BattleTurn( arena, *ours[0], actions );
        for ( auto & command : actions ) {
            if ( command.GetType() != Battle::CommandType::ATTACK )
                continue;
            if ( command.GetNextValue() != static_cast<int>( ours[0]->GetUID() ) )
                return -2;
            const auto * defender = arena.GetTroopUID( command.GetNextValue() );
            if ( !defender || defender->GetArmyColor() != PlayerColor::RED )
                return -3;
            return defender->GetHeadIndex();
        }
        return -1;
    }
}

int main()
{
    world.generateBattleOnlyMap( Maps::Ground::GRASS );
    Player blue( PlayerColor::BLUE ), red( PlayerColor::RED );
    blue.SetControl( CONTROL_AI );
    red.SetControl( CONTROL_AI );
    Players::Set( PlayerColor::BLUE, &blue );
    Players::Set( PlayerColor::RED, &red );
    for ( int i = 0; i < cases; ++i )
        std::printf( "battle %d %d\n", i, targetOfTurn( position( i ) ) );
    Players::Set( PlayerColor::BLUE, nullptr );
    Players::Set( PlayerColor::RED, nullptr );
    return 0;
}
