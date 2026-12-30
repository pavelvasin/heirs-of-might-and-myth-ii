// SPDX-License-Identifier: GPL-2.0-or-later
#pragma once

#include <cassert>
#include <cstdint>
#include <vector>

namespace Rand
{
    // Combat and graphics deliberately use separate streams. The range itself
    // is an input to the combat generator. A fixed result leaves it untouched.
    class CombatRoll final
    {
    public:
        explicit constexpr CombatRoll( const uint32_t seed )
            : _state( seed )
        {}

        static constexpr uint32_t seedForTile( const uint32_t x, const uint32_t y )
        {
            return 100U * x + y;
        }

        constexpr uint32_t state() const
        {
            return _state;
        }

        constexpr uint32_t range( const uint32_t first, const uint32_t last )
        {
            if ( first >= last ) {
                return first;
            }

            // Reduce the entire input polynomial in Z/4096 before extracting
            // the second term. Only the low byte of each scaled bound matters.
            const auto residue = []( const uint32_t bound ) { return ( 13U * bound ) % 256U; };
            const uint32_t phase = _state + 13233U * residue( first ) + 33U * residue( last );
            const uint32_t base = ( phase * 257U % 4096U ) * 7U;
            const uint32_t draw = base + ( base / 16U ) % 256U;
            _state = draw + first + 8U * last;

            const uint64_t width = uint64_t{ last } - first + 1U;
            return first + static_cast<uint32_t>( draw % width );
        }

        constexpr int luck( const int level )
        {
            if ( level == 0 ) {
                return 0;
            }
            const int value = static_cast<int>( range( 1, 24 ) );
            // The equality case only triggers good luck.
            return level > 0 ? ( value <= level ? 1 : 0 ) : ( value < -level ? -1 : 0 );
        }

        constexpr int morale( const int level, const bool human )
        {
            if ( level > 0 ) {
                return static_cast<int>( range( 1, 24 ) ) <= level ? 1 : 0;
            }
            if ( level < 0 && static_cast<int>( range( 1, 12 ) ) <= -level ) {
                return human || range( 1, 4 ) != 1 ? -1 : 0;
            }
            return 0;
        }

        constexpr bool triggers( const uint32_t threshold )
        {
            return range( 1, 100 ) < threshold;
        }

        constexpr bool resisted( const uint32_t resistance )
        {
            assert( resistance <= 100 );
            return range( 1, 99 ) > 100U - resistance;
        }

        constexpr bool halvesStack()
        {
            return range( 1, 5 ) == 2;
        }

    private:
        uint32_t _state;
    };

    inline uint32_t GetWithGen( const uint32_t first, const uint32_t last, CombatRoll & random )
    {
        return random.range( first, last );
    }

    template <class T>
    const T & GetWithGen( const std::vector<T> & items, CombatRoll & random )
    {
        assert( !items.empty() );
        return items[random.range( 0, static_cast<uint32_t>( items.size() - 1 ) )];
    }
}

