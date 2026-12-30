// SPDX-License-Identifier: GPL-2.0-or-later
#pragma once

// The first half has intact armies of one species per side. The second
// half loses one to three of four stacks before the first command.
inline constexpr int casualtyStart = 4000;
inline constexpr int skirmishCount = 8000;
struct Skirmish
{
    explicit Skirmish( const int i )
        : attacking( i % 2 == 0 )
        , difficulty( i / 2 % 5 )
        , experience( i / 10 % 4 == 0 ? 1999 : i / 10 % 4 == 1 ? 2000 : i / 10 % 4 == 2 ? 99999 : 200000 )
        , treasure( i / 40 % 3 == 1 ? 33 : i / 40 % 3 == 2 ? 8 : 0 )
        , lastHero( i % 13 == 0 )
        , actor( 1 + ( i * 23 + i / 17 ) % 66 )
        , enemy( 1 + ( i * 7 + i / 97 ) % 66 )
        , armySize( i < casualtyStart && i / 120 % 2 == 0 ? 1 : 4 )
        , quantity( 1 + i * 91 % 11 )
        , opponents( 1 + i * 23 % 65 )
        , spent( i % 7 > 3 )
        , losses( i < casualtyStart ? 0 : 1 + i % 3 )
        , stride( 1 + i * 19 % 49 )
    {}

    int species( const int slot ) const
    {
        return losses ? 1 + ( actor - 1 + slot * stride ) % 66 : actor;
    }

    bool attacking;
    int difficulty;
    int experience;
    int treasure;
    bool lastHero;
    int actor;
    int enemy;
    int armySize;
    int quantity;
    int opponents;
    bool spent;
    int losses;
    int stride;
};
