// SPDX-License-Identifier: GPL-2.0-or-later
#pragma once

#include "positions.h"

// Each of the 66 attackers acts in 34 close formations per side. In the
// shooting formation all 17 archers act 132 times each per side. In the
// third formation the two lich variants alternate. Targets include every
// species. A position always refers to a unit's *forward* occupied cell.
constexpr int oneSide = 3 * 66 * 34;
constexpr int layoutCount = 2 * oneSide;

inline Position layout( const int index )
{
    const int n = index % oneSide;
    uint32_t random = n + 6204;
    const auto pick = [&random]( const int k ) {
        random = random * 1664525u + 1013904223u;
        return static_cast<int>( random >> 12 ) % k;
    };
    constexpr int shooting[]{ 1, 2, 12, 13, 17, 18, 23, 24, 25, 26, 38, 43, 44, 46, 54, 55, 29 };
    constexpr int distant[]{ 17, 19, 40, 62, 84 };
    constexpr int crowd[]{ 36, 38, 49, 58, 60 };
    // Offset alternate rows so that reflection preserves hex adjacency.
    const auto cell = [index]( const int i ) {
        const int row = i / 11;
        return index < oneSide ? i : row * 11 + 9 + row % 2 - i % 11;
    };
    const int mode = n % 3;
    const int actor = mode == 0 ? ( n / 3 ) % 66 : mode == 1 ? shooting[( n / 3 ) % std::size( shooting )] : 54 + ( n / 3 ) % 2;
    Position p{ { actor, 1 + pick( 35 ), cell( 48 ), 0 }, { 5, 1 + pick( 45 ), cell( 51 ), 0 }, {} };
    for ( int i = 0; i < 5; ++i )
        p.enemy[i] = { pick( 66 ), 1 + pick( 65 ), cell( mode == 0 ? crowd[i] : distant[i] ), pick( 12 ) };
    return p;
}
