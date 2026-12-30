// SPDX-License-Identifier: GPL-2.0-or-later
#include "battle/heirs_roll.h"
#include "battle/heirs_field.h"
#include "battle/heirs_damage.h"
#include "heroes/heirs_movement.h"

#include <iostream>
#include <string>

int main()
{
    std::ios::sync_with_stdio( false );
    std::cin.tie( nullptr );
    std::string cmd;
    uint32_t initial;
    while ( std::cin >> cmd >> initial ) {
        Rand::CombatRoll roller{ initial };
        int a = 0, b = 0, c = 0, d = 0;
        std::cin >> a >> b >> c >> d;
        int64_t value = 0;
        if ( cmd == "seed" ) {
            value = Rand::CombatRoll::seedForTile( a, b );
            roller = Rand::CombatRoll( value );
        }
        else if ( cmd == "draw" ) value = roller.range( a, b );
        else if ( cmd == "luck" ) value = roller.luck( a );
        else if ( cmd == "morale" ) value = roller.morale( a, b );
        else if ( cmd == "proc" ) value = roller.triggers( a );
        else if ( cmd == "genie" ) value = roller.halvesStack();
        else if ( cmd == "resist" ) value = roller.resisted( a );
        else if ( cmd == "hit" ) {
            const double adjusted = a * ( c < 0 ? 0.5 : c > 0 ? 2.0 : 1.0 );
            value = HeirsDamage::roundHit( static_cast<float>( adjusted ) * HeirsDamage::attackFactor( b ) );
        }
        else if ( cmd == "field" ) {
            const auto board = HeirsField::create( static_cast<HeirsField::Terrain>( a ), roller );
            value = board.cover;
            for ( const auto tile : board.cells ) value = ( value * 257 + tile ) % 2147483647;
        }
        else if ( cmd == "move" ) value = HeirsMovement::withSkill( a, b );
        else if ( cmd == "stack" ) {
            value = static_cast<int64_t>( HeirsDamage::rollStack( c, a, b, d == 1, d == 2, [&]( auto low, auto high ){ return roller.range( low, high ); } ) );
        }
        else return 2;
        std::cout << value << ' ' << roller.state() << '\n';
    }
}
