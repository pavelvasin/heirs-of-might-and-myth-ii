// SPDX-License-Identifier: GPL-2.0-or-later
// Presentation adapter for the browser. Widget actions stay in the native
// dialog loops. The JS reader copies each record before returning to C++.
#pragma once
namespace CastleDialog
{
    // Both native fades block town input. Limit this to six display ticks
    // in the web renderer, where each tick also composites a Retina frame.
#ifdef __EMSCRIPTEN__
    inline constexpr int fadeStep = 43;
#else
    inline constexpr int fadeStep = 9;
#endif
}

#ifdef __EMSCRIPTEN__
#include <cstdint>
#include <emscripten.h>
#include "army_bar.h"
#include "army_troop.h"
#include "castle.h"
#include "heroes.h"
#include "localevent.h"
#include "resource.h"
#include "screen.h"

namespace HeirsCastle
{
    // A visit includes both fades and any nested recruitment, construction
    // or hero dialogs. Polls alone cannot identify the lifetime of a town.
    struct Visit final
    {
        explicit Visit( const int race )
        {
            EM_ASM( { if ( window.HeirsCastle ) window.HeirsCastle.enter( $0 ); }, race );
        }

        ~Visit()
        {
            EM_ASM( { if ( window.HeirsCastle ) window.HeirsCastle.leave(); } );
        }

        Visit( const Visit & ) = delete;
        Visit & operator=( const Visit & ) = delete;
    };

    inline uintptr_t address( const char * value )
    {
        return reinterpret_cast<uintptr_t>( value );
    }

    template <class... T>
    inline void record( T... values )
    {
        const int32_t words[]{ static_cast<int32_t>( values )... };
        EM_ASM( {
            if ( window.HeirsCastle )
                window.HeirsCastle.packet( HEAPU8, $0, $1 );
        }, words, sizeof...( values ) );
    }

    inline void begin( const Castle & town, const fheroes2::Display & screen, const int mode, const Funds & funds, const std::string & title )
    {
        record( 0, mode, screen.width(), screen.height(), town.GetRace(), address( town.GetName().c_str() ), town.isCastle(),
                address( title.c_str() ), funds.wood, funds.mercury, funds.ore, funds.sulfur, funds.crystal, funds.gems, funds.gold );
    }

    inline void control( const int id, const fheroes2::Rect & box, const bool enabled = true )
    {
        record( 1, id, box.x + box.width / 2, box.y + box.height / 2, enabled );
    }

    inline void visitor( const int index, const Heroes * hero, const fheroes2::Rect & box, const bool enabled = true )
    {
        control( 10 + index, box );
        if ( hero ) {
            record( 2, index, address( hero->GetName().c_str() ), hero->getPortraitId() - 1, hero->GetRace(), enabled );
        }
    }

    inline void troops( const int index, const Army & army, ArmyBar & bar )
    {
        const auto & area = bar.GetArea();
        const int32_t step = ( area.width + 6 ) / 5;
        const ArmyTroop * selected = bar.isSelected() ? bar.GetSelectedItem() : nullptr;
        for ( int i = 0; i < 5; ++i ) {
            const auto * troop = army.GetTroop( i );
            const bool occupied = troop && troop->isValid();
            record( 3, index, i, occupied ? troop->GetID() - 1 : -1, occupied ? troop->GetCount() : 0, occupied && selected == troop,
                    area.x + step * i + step / 2 - 3, area.y + area.height / 2, occupied ? address( troop->GetName() ) : 0 );
        }
    }

    // Child dialogs take input while the illustrated parent remains visible.
    inline bool poll( LocalEvent & events, const bool sleep = true )
    {
        EM_ASM( { if ( window.HeirsCastle ) window.HeirsCastle.present(); } );
        const bool running = events.HandleEvents( sleep );
        EM_ASM( { if ( window.HeirsCastle ) window.HeirsCastle.pause(); } );
        return running;
    }
}
#endif
