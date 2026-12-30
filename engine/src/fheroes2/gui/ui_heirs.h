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
#pragma once

#include <cstdint>

#include "image.h"
#include "math_base.h"

// Reports native windows and widgets to the browser presentation layer. The calls do nothing outside of the browser build.
namespace Heirs
{
    // True when the browser paints its own windows over this image.
    bool isPainted( const fheroes2::Image & output );

    // Call right after the window background is drawn and before anything is drawn over it.
    void panel( const fheroes2::Image & output, const fheroes2::Rect & area );

    // Everything drawn so far within the area belongs to the window background.
    void shade( const fheroes2::Image & output, const fheroes2::Rect & area );

    // The same without a visible plate. Hides a native sprite that is larger than its painted replacement.
    void absorb( const fheroes2::Image & output, const fheroes2::Rect & area );

    // Call after the widget is drawn. The browser hides the painted widget as soon as these pixels change.
    void glyph( const fheroes2::Image & output, const fheroes2::Rect & area, const char * kind, const int32_t id, const char * title = nullptr,
                const char * detail = nullptr );

    // Dim the area of the screen in the browser, painted layers included. 255 leaves the picture as it is.
    // A lasting veil stays under the windows until the battle is over.
    void veil( const fheroes2::Rect & area, const int32_t brightness, const bool isLasting = false );

    // Luck and morale together with their level.
    void mood( const fheroes2::Image & output, const fheroes2::Rect & area, const bool isMorale, const int32_t level );

    // Wait until the browser unpacks this movie. The engine sees a missing file if it cannot be loaded.
    void requestMovie( const char * fileName );
}
