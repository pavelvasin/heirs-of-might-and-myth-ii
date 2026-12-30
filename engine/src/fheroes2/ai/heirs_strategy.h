// SPDX-License-Identifier: GPL-2.0-or-later
#pragma once

#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <functional>
#include <utility>

// Pure policy calculations. IDs follow Monster and Spell (1 based).
// Keep strategic estimates separate from the damage and pathfinding models.
namespace HeirsAI
{
    using Value = int64_t;

    inline constexpr std::array<int, 67> strength = {
        0, 33, 312, 463, 639, 824, 1130, 1350, 1830, 2273, 4704, 5822,
        109, 299, 512, 865, 1065, 2070, 1921, 2337, 6074, 129, 500,
        716, 554, 658, 1290, 1428, 2702, 10114, 154, 579, 1101, 1751,
        2252, 2878, 18153, 22962, 28144, 134, 493, 951, 1324, 1739, 1935,
        2469, 9589, 22933, 203, 310, 506, 868, 1056, 1685, 2461, 2069,
        2625, 11744, 177, 805, 1545, 5692, 1979, 1732, 1412, 1501, 1690
    };

    inline bool takeGold( const int treasury )
    {
        // The decision uses the balance *before* opening the chest.
        return treasury > 4000;
    }

    struct Stack
    {
        int id;
        uint32_t count;
        bool ranged;
        bool flying;

        Value raw() const
        {
            return id > 0 && id < static_cast<int>( strength.size() ) ? Value( strength[id] ) * count : 0;
        }

        Value weighted() const
        {
            // The first two sizes share a bucket, including two-creature stacks.
            constexpr std::array<uint32_t, 15> cutoffs{ 2, 3, 5, 8, 11, 16, 23, 35, 50, 75, 100, 140, 180, 300, 500 };
            constexpr float scale[] = { -0.58f, -0.30f, -0.10f, 0, 0.21f, 0.32f, 0.5f, 0.75f, 1, 1.4f, 1.63f, 2.1f, 2.42f, 3.08f, 3.9f, 4.4f };
            const auto bucket = std::lower_bound( cutoffs.begin(), cutoffs.end(), count ) - cutoffs.begin();
            double slope = 1;
            if ( ranged || id == 21 || id == 35 || id == 53 || id == 54 || id == 58 ) { // sprite, hydra, both vampires, rogue
                slope = 0.7;
            }
            else if ( id == 15 ) { // wolf
                slope = 0.85;
            }
            else if ( id == 32 || id == 60 ) { // griffin, ghost
                slope = 1.2;
            }
            return static_cast<Value>( static_cast<float>( raw() ) * ( 1 + static_cast<float>( slope * static_cast<double>( scale[bucket] ) ) ) );
        }
    };

    inline Value neutralPower( Stack troop )
    {
        const auto extra = troop.count % 5;
        troop.count /= 5;
        const Value smaller = troop.weighted();
        ++troop.count;
        return ( 5 - extra ) * smaller + extra * troop.weighted();
    }

    struct BattleTarget
    {
        Stack stack;
        int head;
        uint32_t hitPoints;
        uint32_t remaining;
        bool armed;
        bool mirror;
        bool disabled;
        bool hostileMagic;

        Value proximity( const int origin ) const
        {
            // The tactical distance heuristic uses staggered 44 x 42 centres.
            // The actual path is still validated on the battlefield hex grid.
            const auto x = []( int cell ) { return ( cell % 11 ) * 44 - 22 * ( cell / 11 % 2 ); };
            const int dx = std::abs( x( origin ) - x( head ) );
            const int dy = 42 * std::abs( origin / 11 - head / 11 );
            return Value( stack.count ) * hitPoints - 1000 * ( std::max( dx, dy ) + std::min( dx, dy ) / 2 );
        }

        // Lexicographic ordering, ties retain the earlier army slot.
        using Rank = std::pair<int, Value>;
        Rank attack( const int origin, const bool shoot, const bool blocked, const bool ghost ) const
        {
            const int tier = blocked ? 0 : mirror ? 5 : disabled ? 1 : hostileMagic ? 0 : armed ? 4 : stack.flying ? 3 : 2;
            if ( shoot && tier == 2 ) {
                return { tier, proximity( origin ) };
            }
            return { tier, ghost ? -stack.raw() : stack.raw() / ( disabled || hostileMagic ? 2 : 1 ) };
        }

        Rank approach( const int origin ) const
        {
            return { disabled ? 1 : hostileMagic ? 0 : armed ? 4 : stack.flying ? 2 : 3, proximity( origin ) };
        }

        float cloud( const uint32_t casters ) const
        {
            float damage = static_cast<float>( std::min<Value>( remaining, Value( casters ) * 9 ) );
            if ( stack.ranged )
                damage = static_cast<float>( static_cast<double>( damage ) * 1.3 );
            if ( stack.flying )
                damage = static_cast<float>( static_cast<double>( damage ) * 1.3 );
            return static_cast<float>( 100 + hitPoints ) * damage / 100;
        }
    };

    // Strategic contribution of known spells. Each spell first gets its
    // power/duration multiplier, then its affordable cast count. The seven
    // most valuable spells count, with diminishing returns for diversity.
    class SpellBook
    {
    public:
        static constexpr int lastId = 46;
        void learn( const int id, const int power, const uint32_t mana, const uint32_t cost )
        {
            if ( id < 1 || id > lastId || cost == 0 || mana < 3 )
                return;
            constexpr int values[] = { 0, 500, 750, 450, 650, 30, 250, 700, 400, 550, 300, 950, 350, 1000, 500, 200,
                                       650, 300, 575, 200, 500, 300, 450, 100, 275, 450, 200, 1000, 2000, 1300, 1000,
                                       700, 1300, 375, 500, 500, 300, 450, 100, 300, 400, 800, 150, 375, 1000, 1000, 1000 };
            constexpr float casts[] = { 0, 1, 1.75f, 2.35f, 2.85f, 3.35f, 3.7f, 4, 4.26f, 4.5f, 4.7f };
            constexpr float damage[] = { 0, 1, 1.75f, 2.5f, 3.1f, 3.5f, 4, 4.5f, 5.4f, 5.75f, 6.15f };
            constexpr float turns[] = { 0, 0.4f, 0.65f, 0.8f, 1, 1.16f, 1.3f, 1.43f, 1.54f, 1.64f, 1.74f };
            const bool fixed = ( id >= 5 && id <= 7 ) || id == 24 || id == 25;
            const bool timed = ( id >= 10 && id <= 20 ) || id == 23 || id == 27 || id == 31 || id == 32 || id == 38 || id == 39 || ( id >= 41 && id <= 43 );
            const int level = std::clamp( power, 1, 10 );
            const int base = static_cast<int>( values[id] * ( fixed ? 1 : timed ? turns[level] : damage[level] ) );
            int score = std::max( 1, static_cast<int>( base * casts[std::min<uint32_t>( 10, mana / cost )] ) );
            for ( int & entry : _best ) {
                if ( score > entry )
                    std::swap( score, entry );
            }
        }

        int value() const
        {
            constexpr float weight[] = { 1, 0.75f, 0.55f, 0.4f, 0.28f, 0.2f, 0.15f };
            int result = 0;
            for ( size_t i = 0; i < _best.size(); ++i )
                result = static_cast<int>( result + _best[i] * weight[i] );
            return result;
        }

    private:
        std::array<int, 7> _best{};
    };

    struct Commander
    {
        int attackDefense = 0;
        int morale = 0;
        int luck = 0;
        int archery = 0;
        bool goldenBow = false;
        bool siegeSkill = false;
        SpellBook spells;
    };

    enum class Situation { Field, Siege, Garrison };

    struct Forces
    {
        Value raw = 0;
        Value weighted = 0;

        void add( const Stack & stack, const Commander & leader = {}, const Situation situation = Situation::Field )
        {
            constexpr float archery[] = { 1, 1.04f, 1.1f, 1.2f };
            raw += stack.raw();
            Value score = stack.weighted();
            if ( situation == Situation::Garrison ) {
                if ( stack.ranged )
                    score = static_cast<Value>( static_cast<double>( score ) * 1.18 );
                if ( stack.flying )
                    score = static_cast<Value>( static_cast<double>( score ) * 0.95 );
            }
            if ( stack.ranged && leader.archery > 0 )
                score = static_cast<Value>( static_cast<float>( score ) * archery[std::min( leader.archery, 3 )] );
            if ( situation == Situation::Siege ) {
                if ( stack.ranged )
                    score = static_cast<Value>( static_cast<float>( score ) * ( leader.archery || leader.goldenBow ? 1.05f : 0.9f ) );
                const float multiplier = stack.flying ? ( leader.siegeSkill ? 1.05f : 1.1f ) : ( leader.siegeSkill ? 0.95f : 0.75f );
                score = static_cast<Value>( static_cast<float>( score ) * multiplier );
            }
            weighted += score;
        }

        Value value( const Commander & leader, const int buildings = 0, const int turrets = 0, const int guild = 0 ) const
        {
            const float stats = static_cast<float>( 100 + 4 * std::clamp( leader.attackDefense, 0, 20 ) ) / 100;
            Value units = static_cast<Value>( static_cast<float>( weighted ) * stats );
            const int divisor = leader.morale > 0 ? 48 : 24;
            units = units * ( divisor + leader.morale ) / divisor;
            units = units * ( 16 + leader.luck ) / 16;

            const int archers = buildings + turrets * ( buildings / 2 );
            const int defense = static_cast<int>( archers * 400 * ( 1.0 + guild * 0.1 ) );
            Value keep = static_cast<Value>( static_cast<float>( defense ) * stats );
            Value magic = leader.spells.value();
            if ( magic > units )
                magic = magic > units * 2 ? units * 5 / 4 : magic * 2 > units * 3 ? units : units * 3 / 4;
            if ( keep > units )
                keep = keep > units * 2 ? units * 3 / 2 : keep * 2 > units * 3 ? units * 5 / 4 : units * 9 / 10;
            return units + magic + keep;
        }
    };

    enum class Opponent { Neutral, Computer, Human };

    inline float chance( const Value attacker, const Value defender, const Opponent opponent, const int difficulty, const bool warrior, const bool castle )
    {
        float a = static_cast<float>( attacker );
        float d = static_cast<float>( defender );
        if ( castle )
            d = static_cast<float>( static_cast<double>( d ) * 1.11 );
        if ( opponent == Opponent::Neutral )
            a = static_cast<float>( static_cast<double>( a ) * ( 0.7 + difficulty * 0.15 ) );
        if ( opponent == Opponent::Human )
            d = static_cast<float>( static_cast<double>( d ) * 1.14 );
        else if ( warrior )
            a = static_cast<float>( static_cast<double>( a ) * 1.08 );
        const double exponent = std::max( a, d ) > 1000000 ? 2.0 : 2.75;
        const auto power = [exponent]( float v ) { return static_cast<float>( std::pow( static_cast<double>( std::max( v, 1.0f ) ), exponent ) ); };
        const float pa = power( a );
        const double p = static_cast<double>( pa / ( pa + power( d ) ) );
        if ( p < 0.08 )
            return 0;
        const double caution = p < 0.12 ? 0.07 : p < 0.2 ? 0.05 : p < 0.3 ? 0.04 : p < 0.4 ? 0.02 : 0.0;
        return static_cast<float>( p - caution );
    }
}
