// SPDX-License-Identifier: GPL-2.0-or-later
#pragma once

#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>

namespace HeirsSiege
{
    // Wall, tower or gate in each row of the playable 11 by 9 grid.
    inline constexpr std::array<int, 9> boundary{ 8, 19, 29, 40, 50, 62, 73, 85, 96 };

    // Each bit is the row of a structure crossed by an incoming shot. The
    // original grid has one extra column on either side. Use its coordinates
    // for the substeps because single-precision rounding affects corner hits.
    inline uint16_t shotMask( const int from, const int to )
    {
        if ( from < 0 || from >= 99 || to < 0 || to >= 99 )
            return 0;

        const int r0 = from / 11;
        const int r1 = to / 11;
        if ( from >= boundary[r0] || to < boundary[r1] )
            return 0;

        const int dx = to % 11 - from % 11;
        const int dy = r1 - r0;
        const int distance = std::max( std::abs( dx ), std::abs( dy ) );
        const float sx = static_cast<float>( dx ) / distance / 10;
        const float sy = static_cast<float>( dy ) / distance / 10;
        float column = static_cast<float>( from % 11 + 1 );
        float row = static_cast<float>( r0 );
        uint16_t mask = 0;
        for ( int step = 0; step < distance * 10; ++step ) {
            column += sx;
            // The vertical cell index is taken before rounding the stored
            // coordinate to float. This matters when crossing an exact row.
            const double next = static_cast<double>( row ) + sy;
            row = static_cast<float>( next );
            const int y = static_cast<int>( next );
            if ( y >= 0 && y < 9 && static_cast<int>( column ) == 1 + boundary[y] % 11 )
                mask |= 1U << y;
        }
        return mask;
    }
}
