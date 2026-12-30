// SPDX-License-Identifier: GPL-2.0-or-later
#include "heirs_retreat.h"
#include "retreat_cases.h"

#include <cstdio>

int main()
{
    int hp, shooter[67]{}, flyer[67]{};
    for ( int i = 1; i <= 66; ++i )
        if ( std::scanf( "%d %d %d", &hp, &shooter[i], &flyer[i] ) != 3 )
            return 1;

    int failures = 0;
    int withdrawals = 0;
    for ( int i = 0; i < retreatCount; ++i ) {
        const auto f = retreatCase( i );
        HeirsAI::Commander leader;
        int expected;
        if ( std::scanf( "%d %d %d %d", &leader.attackDefense, &leader.morale, &leader.luck, &expected ) != 4 )
            return 1;
        leader.archery = i % 4;
        const auto power = [&]( const auto & units, const HeirsAI::Commander & hero ) {
            HeirsAI::RetreatForce side( hero );
            for ( const auto & u : units )
                side.add( { u.type, static_cast<uint32_t>( u.size ), shooter[u.type] != 0, flyer[u.type] != 0 }, u.spent );
            return side.strength();
        };

        const auto total = HeirsAI::retreatWorth( f.artifact ) + HeirsAI::retreatWorth( f.secondary );
        const HeirsAI::Retreat plan{ f.attacking, f.difficulty, static_cast<uint32_t>( f.experience ), total, f.town, f.opposingTown, f.lastHero, f.victoryTarget };
        const auto ours = power( f.own, leader );
        const auto theirs = power( f.opponent, {} );
        const bool retreat = plan.choose( ours, theirs );
        withdrawals += retreat;
        if ( retreat != expected && ++failures <= 8 )
            std::printf( "case %d: expected %d, got %d, strength %lld vs %lld\n", i, expected, retreat, static_cast<long long>( ours ), static_cast<long long>( theirs ) );
    }
    std::printf( "Retreat: %d choices, %d withdrawals, %d differences\n", retreatCount, withdrawals, failures );
    return failures != 0;
}
