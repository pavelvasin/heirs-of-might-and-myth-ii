// SPDX-License-Identifier: GPL-2.0-or-later
#pragma once
#include <array>
#include <cstdint>

// Numeric test inputs, shared by the reference recorder and portable test.
// Monster and artifact numbers use the engine's one-based convention.
struct MarchingUnit
{
    int type;
    int size;
    bool spent;
};

struct RetreatCase
{
    bool attacking;
    int difficulty;
    int experience;
    int artifact;
    int secondary;
    bool town;
    bool opposingTown;
    bool lastHero;
    bool victoryTarget;
    std::array<MarchingUnit, 6> own;
    std::array<MarchingUnit, 6> opponent;
};

inline constexpr int retreatCount = 20000;

inline RetreatCase retreatCase( const int id )
{
    uint32_t state = id + 1345233;
    const auto next = [&state]( uint32_t limit ) {
        state = state * 1664525U + 1013904223U;
        return static_cast<int>( ( state >> 8 ) % limit );
    };
    constexpr int xp[] = { 0, 1999, 2000, 2049, 5000, 100000, 199999, 200000, 200001, 300000 };
    RetreatCase c{};
    c.attacking = id % 2 == 0;
    c.difficulty = id / 2 % 5;
    c.experience = xp[id / 10 % 10];
    c.artifact = id / 100 % 41;
    c.secondary = id % 5 == 0 ? 17 : id % 3 == 0 ? 22 : 0;
    c.town = !c.attacking && next( 11 ) == 0;
    c.opposingTown = c.attacking && next( 3 ) == 0;
    c.lastHero = next( 17 ) == 0;
    c.victoryTarget = next( 19 ) == 0;
    const int ours = 1 + next( 6 );
    const int theirs = 1 + next( 6 );
    for ( int i = 0; i < ours; ++i ) {
        const int species = next( 2 ) ? next( 6 ) : next( 66 );
        c.own[i] = { 1 + species, 1 + next( id % 7 == 1 ? 30 : 6 ), next( 2 ) > 0 };
    }
    for ( int i = 0; i < theirs; ++i )
        c.opponent[i] = { 1 + next( 66 ), 1 + next( id % 3 ? 21 : 5 ), next( 2 ) > 0 };
    return c;
}
