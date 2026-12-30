// SPDX-License-Identifier: GPL-2.0-or-later
#pragma once

#include "heirs_strategy.h"
#include "army.h"
#include "army_troop.h"
#include "artifact.h"
#include "castle.h"
#include "heroes_base.h"
#include "skill.h"
#include "spell.h"

namespace HeirsAI
{
    static_assert( Monster::PEASANT == 1 && Monster::WATER_ELEMENT == 66 && Monster::GHOST == 60 );
    static_assert( Spell::FIREBALL == 1 && Spell::SUMMONFELEMENT == SpellBook::lastId );

    inline int towerArchers( const Castle & castle )
    {
        // Upgrades contribute one extra virtual archer per building. Multiple
        // floors of the mage guild are already reflected by its attack bonus.
        int count = static_cast<int>( castle.CountBuildings() );
        for ( const auto upgrade : { DWELLING_UPGRADE2, DWELLING_UPGRADE3, DWELLING_UPGRADE4, DWELLING_UPGRADE5, DWELLING_UPGRADE6, DWELLING_UPGRADE7 } )
            count += castle.isBuild( upgrade );
        return count;
    }

    inline Commander describe( const HeroBase & hero )
    {
        Commander info;
        info.attackDefense = hero.GetAttack() + hero.GetDefense();
        info.morale = hero.GetMorale();
        info.luck = hero.GetLuck();
        info.archery = hero.GetLevelSkill( Skill::Secondary::ARCHERY );
        info.goldenBow = hero.GetBagArtifacts().isPresentArtifact( Artifact::GOLDEN_BOW );
        info.siegeSkill = hero.GetLevelSkill( Skill::Secondary::BALLISTICS ) || hero.GetBagArtifacts().isPresentArtifact( Artifact::BALLISTA )
                          || hero.HaveSpell( Spell::EARTHQUAKE );
        const auto mana = hero.GetSpellPoints();
        if ( mana >= 3 && hero.HaveSpellBook() ) {
            const int power = hero.GetPower();
            for ( int id = 1; id <= SpellBook::lastId; ++id ) {
                const Spell spell( id );
                if ( hero.HaveSpell( spell ) )
                    info.spells.learn( id, power, mana, spell.spellPoints( &hero ) );
            }
        }
        return info;
    }

    inline Stack troopInfo( const Troop & troop )
    {
        return { troop.GetID(), troop.GetCount(), troop.isArchers(), troop.isFlying() };
    }

    inline Forces troops( const Army & army, const Commander & leader = {}, const Situation situation = Situation::Field )
    {
        Forces force;
        for ( size_t i = 0; i < army.Size(); ++i ) {
            const Troop * troop = army.GetTroop( i );
            if ( troop && troop->isValid() )
                force.add( troopInfo( *troop ), leader, situation );
        }
        return force;
    }

    inline Value garrison( const Army & army, const Commander & leader, const Castle & town )
    {
        if ( !town.isCastle() )
            return troops( army, leader ).value( leader );
        const int turrets = town.isBuild( BUILD_LEFTTURRET ) + town.isBuild( BUILD_RIGHTTURRET );
        return troops( army, leader, Situation::Garrison ).value( leader, towerArchers( town ), turrets, town.GetLevelMageGuild() );
    }
}
