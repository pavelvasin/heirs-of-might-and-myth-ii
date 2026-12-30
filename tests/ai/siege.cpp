// SPDX-License-Identifier: GPL-2.0-or-later
#include "heirs_siege.h"
#include <cstdio>
int main()
{
    int failures = 0;
    for ( int from = 0; from < 99; ++from ) {
        for ( int to = 0; to < 99; ++to ) {
            unsigned int expected;
            if ( std::scanf( "%3x", &expected ) != 1 )
                return 1;
            const auto mask = HeirsSiege::shotMask( from, to );
            const unsigned int result = mask | ( mask ? 1024 : 0 );
            if ( result != expected && ++failures <= 8 )
                std::printf( "%d -> %d: expected %03x got %03x\n", from, to, expected, result );
        }
    }
    std::printf( "Wall shots: 9801 cell pairs, %d differences\n", failures );
    return failures != 0;
}
