// SPDX-License-Identifier: GPL-2.0-or-later
#pragma once

#include <cstdint>

namespace HeirsMovement
{
    constexpr uint32_t withSkill( const uint32_t points, const uint32_t bonusPercent )
    {
        // The DOS skill coefficient is binary32. The product retains its
        // fractional part until truncation, even at an apparent integer.
        const float coefficient = static_cast<float>( 100U + bonusPercent ) / 100.0f;
        return static_cast<uint32_t>( points * static_cast<double>( coefficient ) );
    }
}
