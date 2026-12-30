// SPDX-License-Identifier: GPL-2.0-or-later
// Real unit turns in a headless arena, using the public BattleTurn entry point.
#include "layout.h"
#include "ai_battle.h"
#include "army.h"
#include "army_troop.h"
#include "battle_arena.h"
#include "battle_army.h"
#include "battle_board.h"
#include "battle_cell.h"
#include "battle_command.h"
#include "battle_troop.h"
#include "castle.h"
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

    int targetOfTurn( const Position & p, const bool reverse = false, const bool inspectShot = false )
    {
        Army a, b;
        a.SetColor( PlayerColor::BLUE );
        b.SetColor( PlayerColor::RED );
        a.GetTroop( 0 )->Set( Monster( p.actor.id + 1 ), p.actor.n );
        a.GetTroop( 1 )->Set( Monster( p.ally.id + 1 ), p.ally.n );
        for ( int j = 0; j < 5; ++j )
            b.GetTroop( j )->Set( Monster( p.enemy[j].id + 1 ), p.enemy[j].n );

        Rand::CombatRoll rng( 998 );
        Battle::Arena arena( reverse ? b : a, reverse ? a : b, 0, false, rng );
        auto & ours = reverse ? arena.getDefendingForce() : arena.getAttackingForce();
        auto & them = reverse ? arena.getAttackingForce() : arena.getDefendingForce();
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
            if ( inspectShot ) {
                const int move = command.GetNextValue();
                // Untargeted shots default to the defender's forward cell.
                const int requested = command.GetNextValue();
                const int target = requested < 0 ? defender->GetHeadIndex() : requested;
                if ( move != -1 || !defender->GetPosition().contains( target ) )
                    return -4;
                return target;
            }
            return defender->GetHeadIndex();
        }
        return -1;
    }
    void compareDamage( const int attackerId, const int defenderId )
    {
        Army a, b;
        a.SetColor( PlayerColor::BLUE );
        b.SetColor( PlayerColor::RED );
        a.GetTroop( 0 )->Set( Monster( attackerId + 1 ), 17 );
        b.GetTroop( 0 )->Set( Monster( defenderId + 1 ), 31 );

        Castle town;
        town._constructedBuildings = BUILD_CASTLE | BUILD_MOAT;
        Rand::CombatRoll rng( 998 );
        Battle::Arena arena( a, b, 0, false, rng );
        auto & actor = *arena.getAttackingForce()[0];
        auto & victim = *arena.getDefendingForce()[0];
        actor.SetPosition( Battle::Position{} );
        victim.SetPosition( Battle::Position{} );
        for ( int i = 0; i < 99; ++i )
            Battle::Board::GetCell( i )->SetObject( 0 );
        actor.SetPosition( 48 );
        victim.SetPosition( 49 );
        const auto raw = 17 * ( actor.GetMonster().GetDamageMin() + actor.GetMonster().GetDamageMax() ) / 2;
        const auto record = [&]( const char * label ) {
            std::printf( "damage %s %d %d %u\n", label, attackerId, defenderId, actor.CalculateDamageUnit( victim, raw ) );
        };
        record( "melee" );
        arena.castle = &town;
        record( "moat" );
        arena.castle = nullptr;
        victim.SetModes( Battle::SP_STONE );
        record( "stone" );
        victim.ResetModes( Battle::SP_STONE );
        actor.SetModes( Battle::SP_DRAGONSLAYER );
        record( "slayer" );
        actor.ResetModes( Battle::SP_DRAGONSLAYER );
        actor._blindRetaliation = true;
        record( "blind" );
        actor._blindRetaliation = false;
        if ( actor.isArchers() ) {
            victim.SetPosition( 51 );
            record( "shot" );
            victim.SetModes( Battle::SP_SHIELD );
            record( "shield" );
            victim.ResetModes( Battle::SP_SHIELD );
            victim.SetPosition( 49 );
            actor._shotsLeft = 0;
            record( "spent" );
        }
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
    for ( int i = 0; i < layoutCount; ++i )
        std::printf( "wide %d %d\n", i, targetOfTurn( layout( i ), i >= oneSide, i % 3 != 0 ) );
    for ( int i = 0; i < 66; ++i )
        for ( int j = 0; j < 66; ++j )
            compareDamage( i, j );
    Players::Set( PlayerColor::BLUE, nullptr );
    Players::Set( PlayerColor::RED, nullptr );
    return 0;
}
