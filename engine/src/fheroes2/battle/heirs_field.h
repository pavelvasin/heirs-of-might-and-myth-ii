// SPDX-License-Identifier: GPL-2.0-or-later
#pragma once

#include <array>
#include <cstdint>
#include <initializer_list>

#include "heirs_roll.h"

namespace HeirsField
{
    // Background families follow the map tile atlas, plus the graveyard.
    enum Terrain : uint8_t
    {
        Water, Grass, Snow, Swamp, Lava, Desert, Dirt, Wasteland, Beach, Graveyard
    };

    struct Layout
    {
        int cover = 0;
        std::array<uint8_t, 99> cells{};
    };

    inline Layout create( const Terrain ground, Rand::CombatRoll & random )
    {
        Layout field;
        int budget = static_cast<int>( random.range( 3, 7 ) );
        if ( random.range( 0, 99 ) < 40 ) {
            // Rejected proposals advance the same generator used by combat.
            constexpr Terrain families[] = { Grass, Snow, Dirt, Wasteland };
            for ( int i = 0; i < 100; ++i ) {
                const int id = static_cast<int>( random.range( 0, 24 ) );
                if ( id > 0 && families[( id - 1 ) / 6] == ground ) {
                    field.cover = id;
                    break;
                }
            }
        }
        const auto block = [&]( std::initializer_list<int> cells ) {
            budget -= static_cast<int>( cells.size() / 2 );
            for ( const int pos : cells ) {
                field.cells[pos] = 0x40;
            }
        };
        // Existing fheroes2 cover footprints in the 11 x 9 visible grid.
        switch ( field.cover ) {
        case 1: case 7: case 13: case 19:
            block( { 25, 26, 27, 28, 40, 51 } );
            break;
        case 2: case 8: case 14: case 20:
            block( { 47, 48, 49, 50, 51 } );
            break;
        case 3: case 15: case 21:
            block( { 35, 41, 46, 47, 48, 49, 50, 51 } );
            break;
        case 9:
            block( { 35, 40, 46, 47, 48, 49, 50 } );
            break;
        case 4: case 10: case 16: case 22:
            block( { 41, 51, 58, 59, 60, 61, 62 } );
            break;
        case 5: case 17:
            block( { 24, 25, 26, 27, 28, 29, 30, 58, 59, 60, 61, 62, 63, 68, 74 } );
            break;
        case 6: case 18:
            block( { 14, 15, 16, 17, 18, 24, 68, 80, 81, 82, 83, 84 } );
            break;
        case 11: case 23:
            block( { 15, 25, 36, 51, 62, 71, 72 } );
            break;
        case 12: case 24:
            block( { 18, 29, 41, 59, 70, 82, 83 } );
            break;
        default:
            break;
        }

        // Sprite eligibility by terrain. Object 32 is an empty choice.
        std::array<bool, 33> allowed{};
        const auto permit = [&]( std::initializer_list<int> ids ) {
            for ( const int id : ids ) allowed[id] = true;
        };
        switch ( ground ) {
        case Water: permit( { 3, 10, 23 } ); break;
        case Grass: permit( { 2, 5, 8, 11, 12, 15, 19, 27, 28 } ); break;
        case Snow: permit( { 22, 26 } ); break;
        case Swamp: permit( { 5, 6, 7, 8, 11, 12, 14, 15, 16, 17, 27 } ); break;
        case Lava: permit( { 29, 31 } ); break;
        case Desert: permit( { 9, 13, 24 } ); break;
        case Dirt: permit( { 2, 5, 7, 11, 14, 19, 27 } ); break;
        case Wasteland: permit( { 9, 13, 18, 20, 21, 24 } ); break;
        case Beach: permit( { 5, 11, 19 } ); break;
        case Graveyard: permit( { 0, 1, 25 } ); break;
        }
        constexpr int minRow[] = { 0,0,2,0,1,1,0,0,1,2,0,0,0,1,0,1,0,1,0,0,0,1,1,0,0,0,1,2,2,0,0,1 };
        constexpr bool wide[] = { false,false,false,false,true,true,false,true,false,false,false,true,false,false,true,true,
                                  false,true,true,true,true,false,true,false,false,true,false,false,false,false,true,true };
        for ( int failures = 0; budget > 0 && failures < 500; ) {
            ++failures;
            const int candidate = static_cast<int>( random.range( 0, 116 ) );
            const uint32_t id = random.range( 0, 32 );
            if ( !allowed[id] ) continue;

            // The sampling grid includes two sentinel columns. A two-hex
            // obstacle must fit entirely between the deployment zones.
            const int x = candidate % 13 - 1;
            const int y = candidate / 13;
            if ( x < 2 || x + wide[id] > 8 || y < minRow[id] ) continue;
            const int pos = y * 11 + x;
            if ( field.cells[pos] || ( wide[id] && field.cells[pos + 1] ) ) continue;

            field.cells[pos] = static_cast<uint8_t>( 0x80 + id );
            if ( wide[id] ) field.cells[pos + 1] = 0x40;
            budget -= 1 + wide[id];
            allowed[id] = false;
            failures = 0;
        }
        return field;
    }
}
