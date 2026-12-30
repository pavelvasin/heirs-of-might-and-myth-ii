// SPDX-License-Identifier: GPL-2.0-or-later
#pragma once

#include "heirs_strategy.h"

namespace HeirsAI
{
    // Only the first 37 entries in the one-based artifact table
    // affect this decision. A cursed item can offset a positive one.
    inline int retreatWorth( const int artifact )
    {
        constexpr std::array<int, 38> scores = {
            0, 13600, 22000, 18000, 14000, 19000, 18500, 22200, 25000, 6000, 4000, 4000, 5600, 1200, 1200, 1200, 1200,
            -1200, 2000, 1800, 1800, 2000, 1000, 3600, 5600, 4000, 5040, 3060, 4420, 5610, 6630, 7000, 6000, 4000, 4500, 2250, 1200, 1200
        };
        return artifact > 0 && artifact < static_cast<int>( scores.size() ) ? scores[artifact] : 0;
    }

    inline constexpr int retreatSlotLimit = 5;

    // Revalue living stacks in slot order. Unspent units receive a 20%
    // head-count bonus before the nonlinear stack weighting.
    class RetreatForce
    {
    public:
        explicit RetreatForce( const Commander & commander )
            : _leader( commander )
        {}

        void add( Stack stack, const bool spent )
        {
            if ( stack.count == 0 || _slots == retreatSlotLimit )
                return;
            ++_slots;
            if ( !spent )
                stack.count += stack.count / 5;
            _force.add( stack, _leader );
        }

        Value strength() const
        {
            return _force.value( _leader );
        }

    private:
        Commander _leader;
        Forces _force;
        int _slots{ 0 };
    };

    struct Retreat
    {
        bool attacking;
        int difficulty;
        uint32_t experience;
        int treasure;
        bool defendingTown;
        bool opposingTown;
        bool lastHeroWithoutTown;
        bool victoryTarget;

        bool eligible() const
        {
            return !defendingTown && !lastHeroWithoutTown && !victoryTarget && ( experience >= 2000 || treasure >= 1000 );
        }

        bool choose( const Value own, Value opponent ) const
        {
            if ( !eligible() || own > 40000 )
                return false;

            // Preserve the reference's truncation between the two modifiers.
            if ( opposingTown )
                opponent += opponent / 10;
            opponent += opponent / 10;
            if ( opponent <= 0 )
                return false;

            const int tier = ( own > 2500 ) + ( own > 5000 ) + ( own > 15000 ) + ( own > 30000 );
            const double bonus = treasure > 10000 ? 0.06 : treasure > 5000 ? 0.05 : treasure > 0 ? 0.04 : 0;
            float threshold = static_cast<float>( 0.16f + bonus );
            threshold = static_cast<float>( threshold - 0.02 * tier );
            threshold = static_cast<float>( threshold - 0.015 * ( 4 - std::clamp( difficulty, 0, 4 ) ) );
            // Gold uses integer division for experience, then caps the benefit.
            if ( experience >= 200000 )
                threshold += 0.03f;
            if ( attacking )
                threshold = static_cast<float>( threshold - 0.06 );

            const float ratio = static_cast<float>( static_cast<float>( own ) / static_cast<double>( own + opponent ) );
            return ratio < std::min( 0.16f, threshold );
        }
    };
}
