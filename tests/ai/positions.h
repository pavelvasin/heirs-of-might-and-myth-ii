// SPDX-License-Identifier: GPL-2.0-or-later
#pragma once

#include <cstdint>
#include <iterator>

// Synthetic positions use zero-based roster indices. The conversion to the
// engine's one-based monster enum is done by each driver's input adapter.
struct Group
{
    int id;
    int n;
    int pos;
    int status;
};

struct Position
{
    Group actor;
    Group ally;
    Group enemy[5];
};

constexpr int sizes[] = { 1, 2, 3, 4, 5, 6, 8, 9, 11, 12, 16, 17, 23, 24, 35, 36, 50, 51, 75, 76, 100, 101, 140, 141, 180, 181, 300, 301, 500, 501, 1000 };
constexpr int treasuries[] = { 0, 1, 1000, 3999, 4000, 4001, 5000, 100000 };
constexpr int cases = 1500;

inline Position position( const int n )
{
    // An explicit generator keeps the fixtures identical on different hosts.
    uint32_t random = n + 503;
    const auto pick = [&random]( const int k ) {
        random = random * 1664525u + 1013904223u;
        return static_cast<int>( random >> 12 ) % k;
    };
    constexpr int kinds[] = { 0, 1, 2, 3, 5, 6, 9, 11, 12, 13, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 30, 32, 33, 38, 40, 41,
                              43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 57, 59, 60, 62, 63, 64, 65 };
    constexpr int walkers[] = { 0, 3, 5, 6, 9, 11, 15, 16, 19, 21, 22, 32, 33, 40, 41, 45, 47, 48, 49, 50, 51, 57, 62, 63, 64, 65 };
    constexpr int distant[] = { 18, 39, 41, 51, 82 };
    constexpr int adjacent[] = { 35, 36, 47, 57, 58 };

    const bool blocked = n % 5 == 1;
    const bool lich = n % 5 == 2;
    const bool melee = n % 5 == 3;
    const bool simple = n % 5 == 4;
    const int actor = melee ? ( n % 2 ? 59 : 5 ) : ( lich ? 54 : 2 );
    Position p{ { actor, 1 + pick( 51 ), 46, 0 }, { 5, 1 + pick( 10 ), 40, 0 }, {} };
    for ( int i = 0; i < 5; ++i ) {
        const int id = simple ? walkers[pick( std::size( walkers ) )] : kinds[pick( std::size( kinds ) )];
        const int pos = melee || ( blocked && i < 2 ) ? adjacent[i] : distant[i];
        const int status = simple || i == 0 ? 0 : pick( 12 );
        p.enemy[i] = { id, 1 + pick( 55 ), pos, status };
    }
    return p;
}

inline bool known( const uint32_t i, const uint32_t spell )
{
    // Single-spell cases first, followed by mixed spellbooks.
    if ( i < 46 )
        return spell == i;
    return ( i * 7459u + spell * 73u + spell * spell * 17u ) % 113 < i % 53;
}
