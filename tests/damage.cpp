// SPDX-License-Identifier: GPL-2.0-or-later
#include "../engine/src/fheroes2/battle/heirs_damage.h"
#include <cassert>
#include <cmath>
#include <fstream>
#include <iostream>

int main(int argc, char **argv)
{
    using namespace HeirsDamage;
    int checks = 0;
    int decimalDifferences = 0;
    float table[41]{};
    if (argc > 1) {
        std::ifstream binary(argv[1],std::ios::binary);
        binary.seekg(1463220);
        binary.read(reinterpret_cast<char *>(table), sizeof table);
        if (!binary) return 2;
    }
    for ( int d=-30; d<=30; ++d ) {
        const int factor = std::clamp(100 + d * (d < 0 ? 5 : 10),20,300);
        const float multiplier = argc>1 ? table[std::clamp(d+20,0,40)] : static_cast<float>(factor/100.0);
        assert(attackFactor(d)==multiplier);
        // Check half points as well as lower and upper caps.
        for ( int base=1; base<=1000; ++base ) {
            const float scaled=base*multiplier;
            const auto expected=std::max(1L,std::lround(scaled));
            decimalDifferences += expected != std::max(1,(base*factor+50)/100);
            assert(roundHit(static_cast<float>(base) * attackFactor(d)) == expected);
            ++checks;
        }
    }
    for ( unsigned n=1; n<=1024; ++n ) {
        unsigned draws = 0;
        auto roll = [&](unsigned lo,unsigned hi){
            assert(lo == 2 && hi == 5);
            return lo + draws++ % (hi-lo+1);
        };
        const auto total = rollStack(n,2,5,false,false,roll);
        const auto tail = n % 4;
        assert(total == 14*(n/4) + tail*(tail+3)/2);
        assert(draws == n);
        assert(rollStack(n,2,5,true,false,roll) == n*5);
        assert(rollStack(n,2,5,false,true,roll) == n*2);
        assert(rollStack(n,3,3,false,false,roll) == n*3);
        assert(draws == n);
        checks+=6;
    }
    assert(decimalDifferences==110);
    std::cout << "Passed " << checks << " damage checks. Single-precision scaling differs from decimal scaling in " << decimalDifferences << " cases.\n";
}
