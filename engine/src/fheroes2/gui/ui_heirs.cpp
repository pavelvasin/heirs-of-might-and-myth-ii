/***************************************************************************
 *   fheroes2: https://github.com/ihhub/fheroes2                           *
 *   Copyright (C) 2026                                             *
 *                                                                         *
 *   This program is free software; you can redistribute it and/or modify  *
 *   it under the terms of the GNU General Public License as published by  *
 *   the Free Software Foundation; either version 2 of the License, or     *
 *   (at your option) any later version.                                   *
 *                                                                         *
 *   This program is distributed in the hope that it will be useful,       *
 *   but WITHOUT ANY WARRANTY; without even the implied warranty of        *
 *   MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the         *
 *   GNU General Public License for more details.                          *
 *                                                                         *
 *   You should have received a copy of the GNU General Public License     *
 *   along with this program; if not, write to the                         *
 *   Free Software Foundation, Inc.,                                       *
 *   59 Temple Place - Suite 330, Boston, MA  02111-1307, USA.             *
 ***************************************************************************/

#include "ui_heirs.h"

#ifdef __EMSCRIPTEN__
#include <emscripten.h>

bool Heirs::isPainted( const fheroes2::Image & output )
{
    return output.width() == 960 && output.height() == 600 && EM_ASM_INT( { return window.HeirsInk && window.Gold && window.Gold.pref.hd !== false ? 1 : 0; } ) != 0;
}

void Heirs::panel( const fheroes2::Image & output, const fheroes2::Rect & area )
{
    if ( isPainted( output ) ) {
        EM_ASM( { if ( window.HeirsInk ) window.HeirsInk.panel( HEAPU8, $0, $1, $2, $3, $4, 3 ); }, output.image(), area.x, area.y, area.width, area.height );
    }
}

void Heirs::shade( const fheroes2::Image & output, const fheroes2::Rect & area )
{
    if ( isPainted( output ) ) {
        EM_ASM( { if ( window.HeirsInk ) window.HeirsInk.shade( HEAPU8, $0, $1, $2, $3, $4 ); }, output.image(), area.x, area.y, area.width, area.height );
    }
}

void Heirs::veil( const fheroes2::Rect & area, const int32_t brightness, const bool isLasting )
{
    EM_ASM( { if ( window.HeirsInk ) window.HeirsInk.veil( $0, $1, $2, $3, $4 / 255, !!$5 ); }, area.x, area.y, area.width, area.height, brightness,
            isLasting ? 1 : 0 );
}

void Heirs::absorb( const fheroes2::Image & output, const fheroes2::Rect & area )
{
    if ( isPainted( output ) ) {
        EM_ASM( { if ( window.HeirsInk ) window.HeirsInk.shade( HEAPU8, $0, $1, $2, $3, $4, 1 ); }, output.image(), area.x, area.y, area.width, area.height );
    }
}

void Heirs::glyph( const fheroes2::Image & output, const fheroes2::Rect & area, const char * kind, const int32_t id, const char * title /* = nullptr */,
                   const char * detail /* = nullptr */ )
{
    if ( isPainted( output ) ) {
        EM_ASM( { if ( window.HeirsInk ) window.HeirsInk.glyph( HEAPU8, $0, $1, $2, $3, $4, $5, $6, $7, $8 ); }, output.image(), area.x, area.y, area.width,
                area.height, kind, id, title, detail );
    }
}

void Heirs::mood( const fheroes2::Image & output, const fheroes2::Rect & area, const bool isMorale, const int32_t level )
{
    glyph( output, area, isMorale ? "spirit" : "fortune", level + 3 );
}

void Heirs::requestMovie( const char * fileName )
{
    EM_ASM( { if ( window.HeirsReels ) window.HeirsReels.want( UTF8ToString( $0 ) ); }, fileName );
    while ( EM_ASM_INT( { return window.HeirsReels && window.HeirsReels.pending ? 1 : 0; } ) ) {
        emscripten_sleep( 16 );
    }
}
#else
bool Heirs::isPainted( const fheroes2::Image & /* unused */ )
{
    return false;
}

void Heirs::veil( const fheroes2::Rect & /* unused */, const int32_t /* unused */, const bool /* unused */ )
{
    // Do nothing.
}

void Heirs::absorb( const fheroes2::Image & /* unused */, const fheroes2::Rect & /* unused */ )
{
    // Do nothing.
}

void Heirs::panel( const fheroes2::Image & /* unused */, const fheroes2::Rect & /* unused */ )
{
    // Do nothing.
}

void Heirs::shade( const fheroes2::Image & /* unused */, const fheroes2::Rect & /* unused */ )
{
    // Do nothing.
}

void Heirs::glyph( const fheroes2::Image & /* unused */, const fheroes2::Rect & /* unused */, const char * /* unused */, const int32_t /* unused */,
                   const char * /* unused */, const char * /* unused */ )
{
    // Do nothing.
}

void Heirs::mood( const fheroes2::Image & /* unused */, const fheroes2::Rect & /* unused */, const bool /* unused */, const int32_t /* unused */ )
{
    // Do nothing.
}

void Heirs::requestMovie( const char * /* unused */ )
{
    // Do nothing.
}
#endif
