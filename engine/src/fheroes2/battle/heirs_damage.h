// SPDX-License-Identifier: GPL-2.0-or-later
#pragma once

#include <algorithm>
#include <cstdint>
#include <limits>

namespace HeirsDamage
{
    constexpr float attackFactor( const int difference )
    {
        const int r = std::clamp( difference, -16, 20 );
        return static_cast<float>( 100 + r * ( r > 0 ? 10 : 5 ) ) / 100.0f;
    }

    template <class Roll>
    double rollStack( const uint32_t count, const uint32_t low, const uint32_t high, const bool blessed, const bool cursed, Roll roll )
    {
        if ( blessed || cursed || low == high )
            return static_cast<double>( count ) * ( blessed ? high : low );

        uint64_t total = 0;
        for ( uint32_t i = 0; i < count; ++i )
            total += roll( low, high );
        return static_cast<double>( total );
    }

    inline uint32_t roundHit( const double amount )
    {
        // Convert the intermediate to single precision before half-up rounding.
        return static_cast<uint32_t>( std::clamp<double>( static_cast<float>( amount ) + 0.5, 1.0, std::numeric_limits<uint32_t>::max() ) );
    }
}
