// SPDX-License-Identifier: GPL-2.0-or-later
#include "heirs_strategy.h"
#include "positions.h"

#include <cstdio>
#include <limits>

namespace
{
    struct Species
    {
        int hp;
        bool ranged;
        bool flying;
    };

    Species units[66];

    HeirsAI::Stack stack( const Group & g )
    {
        return { g.id + 1, static_cast<uint32_t>( g.n ), units[g.id].ranged, units[g.id].flying };
    }

    HeirsAI::BattleTarget target( const Group & g )
    {
        const auto s = stack( g );
        const auto hp = static_cast<uint32_t>( units[g.id].hp );
        return { s, g.pos, hp, hp * s.count, s.ranged && g.status != 4, g.status == 3, g.status == 1, g.status == 2 };
    }

    bool adjacent( const int a, const int b )
    {
        const int dx = std::abs( a % 11 * 2 - a / 11 % 2 - b % 11 * 2 + b / 11 % 2 );
        const int dy = std::abs( a / 11 - b / 11 );
        return dy < 2 && dx + dy == 2;
    }

    // Exercise the pure ordering on the same inputs used by the arena. The
    // optional arena test checks that the engine issues the corresponding order.
    int choose( const Position & p )
    {
        const auto actor = target( p.actor );
        bool blocked = false;
        for ( const auto & g : p.enemy )
            blocked |= actor.armed && adjacent( g.pos, p.actor.pos );

        int result = -1;
        HeirsAI::BattleTarget::Rank best{};
        float bestCloud = std::numeric_limits<float>::lowest();
        for ( const auto & g : p.enemy ) {
            if ( ( blocked || !actor.armed ) && !adjacent( g.pos, p.actor.pos ) )
                continue;
            const auto t = target( g );
            if ( p.actor.id == 54 && !blocked ) {
                float value = t.cloud( p.actor.n );
                for ( const auto & near : p.enemy ) {
                    if ( adjacent( near.pos, g.pos ) )
                        value += target( near ).cloud( p.actor.n );
                }
                if ( adjacent( p.ally.pos, g.pos ) )
                    value -= target( p.ally ).cloud( p.actor.n );
                if ( value > bestCloud ) {
                    result = g.pos;
                    bestCloud = value;
                }
            }
            else {
                const auto candidate = t.attack( p.actor.pos, actor.armed, blocked, p.actor.id == 59 );
                if ( result < 0 || best < candidate ) {
                    result = g.pos;
                    best = candidate;
                }
            }
        }
        return result;
    }
}

int main()
{
    using namespace HeirsAI;
    for ( int gold : treasuries )
        std::printf( "chest %d %d\n", gold, static_cast<int>( takeGold( gold ) ) );

    for ( int id = 0; id < 66; ++id ) {
        int hp, shoot, fly;
        if ( std::scanf( "%d%d%d", &hp, &shoot, &fly ) != 3 )
            return 2;
        units[id] = { hp, shoot != 0, fly != 0 };
        std::printf( "base %d %d %d %d %d\n", id, strength[id + 1], hp, shoot, fly );
        for ( int n : sizes ) {
            const auto group = stack( { id, n, 0, 0 } );
            std::printf( "army %d %d %d\n", id, n, static_cast<int>( group.weighted() ) );
            // Check the optimized neutral split against five explicit slots.
            Value five = 0;
            for ( int j = 0; j < 5; ++j )
                five += stack( { id, n / 5 + ( j < n % 5 ), 0, 0 } ).weighted();
            if ( five != neutralPower( group ) )
                return 3;
        }
    }

    int manaCost[46];
    for ( int & cost : manaCost ) {
        if ( std::scanf( "%d", &cost ) != 1 )
            return 2;
    }
    for ( int i = 0; i < cases; ++i ) {
        const auto p = position( i );
        Commander hero;
        hero.attackDefense = i % 21 + i % 7;
        hero.archery = i % 4;
        hero.siegeSkill = ( i / 4 ) % 2 != 0;
        int bows;
        if ( std::scanf( "%d%d%d", &hero.morale, &hero.luck, &bows ) != 3 )
            return 2;
        for ( int j = 0; j < 46; ++j ) {
            if ( known( i, j ) )
                hero.spells.learn( j + 1, i % 15, i < 46 ? 40 : ( i * 17 ) % 201, manaCost[j] );
        }
        Forces normal, assault, fort;
        for ( auto g : p.enemy ) {
            if ( i % 4 == 0 )
                g.n = 1;
            normal.add( stack( g ), hero );
            assault.add( stack( g ), hero, Situation::Siege );
            fort.add( stack( g ), hero, Situation::Garrison );
        }
        const int sides = ( i % 2 ) + ( i / 2 ) % 2;
        std::printf( "hero %d %d %d %d %d %d %d\n", i, hero.morale, hero.luck, bows, static_cast<int>( normal.value( hero ) ),
                     static_cast<int>( assault.value( hero ) ), static_cast<int>( fort.value( hero, bows, sides, i % 6 ) ) );
    }

    for ( int i = 0; i < cases; ++i ) {
        auto p = position( i );
        std::printf( "battle %d %d\n", i, choose( p ) );
        Forces attacker, defender;
        p.actor.n *= 1 + i % 50;
        attacker.add( stack( p.actor ) );
        attacker.add( stack( p.ally ) );
        for ( const auto & g : p.enemy )
            defender.add( stack( g ) );
        const auto opponent = static_cast<Opponent>( ( i / 3 ) % 3 );
        const float probability = chance( attacker.weighted, defender.weighted, opponent, i % 5, i % 2 == 0, false );
        std::printf( "odds %d %.9g\n", i, probability );
    }
}
