/***************************************************************************
 *   fheroes2: https://github.com/ihhub/fheroes2                           *
 *   Copyright (C) 2024 - 2026                                             *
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

#include "ai_battle.h"

#include <algorithm>
#include <array>
#include <cassert>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <functional>
#include <limits>
#include <map>
#include <numeric>
#include <optional>
#include <ostream>
#include <set>
#include <string>
#include <tuple>
#include <type_traits>
#include <utility>
#include <vector>

#include "artifact.h"
#include "artifact_info.h"
#include "battle.h"
#include "battle_arena.h"
#include "battle_army.h"
#include "battle_board.h"
#include "battle_cell.h"
#include "battle_command.h"
#include "battle_tower.h"
#include "battle_troop.h"
#include "castle.h"
#include "color.h"
#include "difficulty.h"
#include "game.h"
#include "game_static.h"
#include "heroes.h"
#include "heirs_army.h"
#include "heroes_base.h"
#include "kingdom.h"
#include "logging.h"
#include "monster.h"
#include "monster_info.h"
#include "resource.h"
#include "settings.h"
#include "skill.h"
#include "speed.h"
#include "spell.h"
#include "spell_info.h"
#include "spell_storage.h"

namespace
{
    // Gold indexes a two-cell stack by the rear cell. fheroes2 stores
    // its forward cell first. The tail follows the unit when it turns.
    int referenceCell( const Battle::Unit & unit )
    {
        return unit.isWide() ? unit.GetTailIndex() : unit.GetHeadIndex();
    }

    HeirsAI::BattleTarget evaluateStack( const Battle::Unit & unit )
    {
        const Monster creature = unit.GetMonster();
        return { { creature.GetID(), unit.GetCount(), creature.isArchers(), creature.isFlying() },
                 referenceCell( unit ), creature.GetHitPoints(), unit.GetHitPoints(), unit.isArchers(), unit.Modes( Battle::CAP_MIRRORIMAGE ),
                 unit.Modes( Battle::SP_BLIND | Battle::IS_PARALYZE_MAGIC ), unit.Modes( Battle::SP_BERSERKER | Battle::SP_HYPNOTIZE ) };
    }

    // A cloud is centred on the target's reference cell. Each adjacent stack contributes
    // once even when both halves are in range. Allies count against the shot.
    float scoreCloud( Battle::Arena & arena, const Battle::Unit & caster, const Battle::Unit & enemy )
    {
        float result = evaluateStack( enemy ).cloud( caster.GetCount() );
        std::array<const Battle::Unit *, 7> hit{ &enemy };
        auto end = hit.begin() + 1;
        constexpr Battle::CellDirection clockwise[] = { Battle::CellDirection::TOP_RIGHT, Battle::CellDirection::RIGHT, Battle::CellDirection::BOTTOM_RIGHT,
                                                       Battle::CellDirection::BOTTOM_LEFT, Battle::CellDirection::LEFT, Battle::CellDirection::TOP_LEFT };
        for ( const auto dir : clockwise ) {
            if ( !Battle::Board::isValidDirection( referenceCell( enemy ), dir ) )
                continue;
            const Battle::Unit * unit = arena.GetTroopBoard( Battle::Board::GetIndexDirection( referenceCell( enemy ), dir ) );
            if ( !unit || !unit->isValid() || std::find( hit.begin(), end, unit ) != end )
                continue;
            *end++ = unit;
            const float effect = evaluateStack( *unit ).cloud( caster.GetCount() );
            result += unit->GetColor() == caster.GetCurrentColor() ? -effect : effect;
        }
        return result;
    }

    const std::vector<int32_t> cellsUnderWallsIndexes = { 7, 28, 49, 72, 95 };

    struct MeleeAttackOutcome
    {
        int32_t fromIndex{ -1 };
        double attackValue{ std::numeric_limits<double>::lowest() };
        double positionValue{ std::numeric_limits<double>::lowest() };
        bool canAttackImmediately{ false };
    };

    bool ValueHasImproved( double primary, double primaryMax, double secondary, double secondaryMax )
    {
        return primaryMax < primary || ( secondaryMax < secondary && std::fabs( primaryMax - primary ) < 0.001 );
    }

    bool IsOutcomeImproved( const MeleeAttackOutcome & newOutcome, const MeleeAttackOutcome & previous )
    {
        // Composite priority criteria:
        // Primary - whether the enemy unit can be attacked during the current turn
        // Secondary - position value
        // Tertiary - enemy unit's threat
        return ( newOutcome.canAttackImmediately && !previous.canAttackImmediately )
               || ( newOutcome.canAttackImmediately == previous.canAttackImmediately
                    && ValueHasImproved( newOutcome.positionValue, previous.positionValue, newOutcome.attackValue, previous.attackValue ) );
    }

    double doubleCellAttackValue( const Battle::Unit & attacker, const Battle::Unit & target, const int32_t from, const int32_t targetCell )
    {
        const Battle::Cell * behind = Battle::Board::GetCell( targetCell, Battle::Board::GetDirection( from, targetCell ) );
        const Battle::Unit * secondaryTarget = ( behind != nullptr ) ? behind->GetUnit() : nullptr;

        if ( secondaryTarget && secondaryTarget->GetUID() != target.GetUID() && secondaryTarget->GetUID() != attacker.GetUID() ) {
            return secondaryTarget->evaluateThreatForUnit( attacker );
        }

        return 0.0;
    }

    std::pair<int32_t, Battle::CellDirection> optimalAttackVector( const Battle::Unit & attacker, const Battle::Unit & target, const Battle::Position & attackPos )
    {
        assert( attackPos.isValidForUnit( attacker ) );
        assert( Battle::Board::CanAttackTargetFromPosition( attacker, target, attackPos.GetHead()->GetIndex() ) );

        const Battle::Position & targetPos = target.GetPosition();

        const std::array<const Battle::Cell *, 2> attackCells = { attackPos.GetHead(), attackPos.GetTail() };
        const std::array<const Battle::Cell *, 2> targetCells = { targetPos.GetHead(), targetPos.GetTail() };

        std::pair<int32_t, Battle::CellDirection> bestAttackVector{ -1, Battle::CellDirection::UNKNOWN };
        double bestAttackValue = 0.0;

        for ( const Battle::Cell * attackCell : attackCells ) {
            if ( attackCell == nullptr ) {
                continue;
            }

            const int32_t attackCellIdx = attackCell->GetIndex();

            if ( !Battle::Board::CanAttackFromCell( attacker, attackCellIdx ) ) {
                continue;
            }

            for ( const Battle::Cell * targetCell : targetCells ) {
                if ( targetCell == nullptr ) {
                    continue;
                }

                const int32_t targetCellIdx = targetCell->GetIndex();

                if ( !Battle::Board::isNearIndexes( attackCellIdx, targetCellIdx ) ) {
                    continue;
                }

                if ( !attacker.isDoubleCellAttack() ) {
                    return { targetCellIdx, Battle::Board::GetDirection( attackCellIdx, targetCellIdx ) };
                }

                const double attackValue = doubleCellAttackValue( attacker, target, attackCellIdx, targetCellIdx );
                if ( bestAttackVector.first == -1 || bestAttackValue < attackValue ) {
                    bestAttackVector = { targetCellIdx, Battle::Board::GetDirection( attackCellIdx, targetCellIdx ) };
                    bestAttackValue = attackValue;
                }
            }
        }

        return bestAttackVector;
    }

    double optimalAttackValue( const Battle::Unit & attacker, const Battle::Unit & target, const Battle::Position & attackPos, const double allEnemiesThreat )
    {
        assert( attackPos.isValidForUnit( attacker ) );

        if ( attacker.isAllAdjacentCellsAttack() ) {
            const Battle::Board * board = Battle::Arena::GetBoard();

            std::set<const Battle::Unit *> unitsUnderAttack;

            for ( const int32_t index : Battle::Board::GetAroundIndexes( attackPos ) ) {
                const Battle::Unit * unit = board->at( index ).GetUnit();

                // Attacking unit can be under the influence of the Hypnotize spell
                if ( unit == nullptr || unit == &attacker || unit->GetColor() == attacker.GetCurrentColor() ) {
                    continue;
                }

                unitsUnderAttack.insert( unit );
            }

            return std::accumulate( unitsUnderAttack.begin(), unitsUnderAttack.end(), static_cast<double>( 0.0 ),
                                    [&attacker]( const double total, const Battle::Unit * unit ) { return total + unit->evaluateThreatForUnit( attacker ); } );
        }

        double attackValue = target.evaluateThreatForUnit( attacker );

        // A double cell attack should only be considered if the attacker is actually able to attack the target from the given attack position. Otherwise, the attacker
        // can at least block the target if the target is a shooter, so this position can be valuable in any case.
        if ( attacker.isDoubleCellAttack() && Battle::Board::CanAttackTargetFromPosition( attacker, target, attackPos.GetHead()->GetIndex() ) ) {
            const auto [attackTargetIdx, attackDirection] = optimalAttackVector( attacker, target, attackPos );
            assert( Battle::Board::isValidDirection( attackTargetIdx, Battle::Board::GetReflectDirection( attackDirection ) ) );

            attackValue
                += doubleCellAttackValue( attacker, target, Battle::Board::GetIndexDirection( attackTargetIdx, Battle::Board::GetReflectDirection( attackDirection ) ),
                                          attackTargetIdx );
        }

        if ( attacker.isAbilityPresent( fheroes2::MonsterAbilityType::SOUL_EATER ) || attacker.isAbilityPresent( fheroes2::MonsterAbilityType::HP_DRAIN ) ) {
            const bool isExtraLogicAllowed = Difficulty::isBasicAIBattleLogicApplicable( Game::getDifficulty(), attacker.isControlHuman() );
            if ( !isExtraLogicAllowed ) {
                return attackValue;
            }

            const uint32_t futureKilled = target.HowManyWillBeKilled( attacker.getPotentialDamage( target ) );

            uint32_t ressurectPoints{ 0 };
            if ( attacker.isAbilityPresent( fheroes2::MonsterAbilityType::SOUL_EATER ) ) {
                ressurectPoints = futureKilled * attacker.Monster::GetHitPoints();
            }
            else {
                // If this assertion blows up then you changed the above logic without changing it here.
                assert( attacker.isAbilityPresent( fheroes2::MonsterAbilityType::HP_DRAIN ) );

                ressurectPoints = futureKilled * target.Monster::GetHitPoints();
                ressurectPoints = std::min( ressurectPoints, attacker.GetMissingHitPoints() );
            }

            // The Soul Eater and HP Drain abilities affect the course of the battle in two ways:
            // 1. During the turn, the target (and other powerful troops) would need to
            //    attack the current monster (attacker) that is going to be resurrected.
            constexpr double avgNumberOfPowerfulTargets{ 1.5 };
            attackValue += ressurectPoints / avgNumberOfPowerfulTargets;

            // 2. The attacker would become stronger and during the next turn would be able to make more damage.
            //    As a result, the defender's army would make less turns.

            // Average number of troops like attacker in attacker's army.
            constexpr double avgNumOfAttackers{ 2.0 };

            // Average number of turns needed to bring allEnemiesThreat to zero ( = number of battle turns).
            constexpr double avgBattleTurns{ 5.0 };

            // *0.5 is to get average hit points of the troop in the battle.
            const double powerRatio = 1 + std::max( ressurectPoints - allEnemiesThreat / avgNumOfAttackers, 0.0 ) / ( attacker.GetHitPoints() * 0.5 );
            const double killTimeRatio = 1 / powerRatio;
            assert( killTimeRatio <= 1 );

            attackValue += ( allEnemiesThreat / avgNumOfAttackers ) * avgBattleTurns * ( 1 - killTimeRatio );
        }

        return attackValue;
    }

    using PositionValues = std::map<Battle::Position, double>;

    PositionValues evaluatePotentialAttackPositions( Battle::Arena & arena, const Battle::Unit & attacker )
    {
        // Attacking unit can be under the influence of the Hypnotize spell
        Battle::Units enemies( arena.getEnemyForce( attacker.GetCurrentColor() ).getUnits(), Battle::Units::REMOVE_INVALID_UNITS_AND_SPECIFIED_UNIT, &attacker );

        // For each position near enemy units, select the maximum attack value among neighboring enemy melee units, and then add the sum of the attack values of
        // neighboring enemy archers to encourage the use of attacking positions that block these archers
        std::sort( enemies.begin(), enemies.end(), []( const Battle::Unit * unit1, const Battle::Unit * unit2 ) { return !unit1->isArchers() && unit2->isArchers(); } );

        const double allEnemiesThreat = std::accumulate( enemies.begin(), enemies.end(), 0.0, [&attacker]( const double total, const Battle::Unit * unit ) {
            return total + unit->evaluateThreatForUnit( attacker );
        } );

        PositionValues result;

        for ( const Battle::Unit * enemyUnit : enemies ) {
            assert( enemyUnit != nullptr && enemyUnit->isValid() );

            std::set<Battle::Position> processedPositions;

            // Wide attacker can occupy positions from which it is able to block or attack several units at once, even if there are not one but two cells between
            // these units, e.g. like this:
            //
            // | | | |U|
            // | |A|A| |
            // |U| | | |
            //
            // It is necessary to correctly evaluate such a position as a position located "nearby" in relation to both units.
            for ( const int32_t idx : Battle::Board::GetDistanceIndexes( *enemyUnit, attacker.isWide() ? 2 : 1 ) ) {
                const Battle::Position pos = Battle::Position::GetPosition( attacker, idx );
                if ( pos.GetHead() == nullptr ) {
                    continue;
                }

                assert( pos.isValidForUnit( attacker ) );

                const uint32_t dist = Battle::Board::GetDistance( pos, enemyUnit->GetPosition() );
                assert( dist > 0 );

                if ( dist != 1 ) {
                    continue;
                }

                if ( !arena.isPositionReachable( attacker, pos, false ) ) {
                    continue;
                }

                if ( const auto [dummy, inserted] = processedPositions.insert( pos ); !inserted ) {
                    continue;
                }

                const double attackValue = optimalAttackValue( attacker, *enemyUnit, pos, allEnemiesThreat );

                if ( const auto [iter, inserted] = result.try_emplace( pos, attackValue ); !inserted ) {
                    // If attacker is able to attack all adjacent cells, then the values of all units in adjacent cells (including archers) have already been taken into
                    // account
                    if ( attacker.isAllAdjacentCellsAttack() ) {
                        // Silence the -Wfloat-equal, since the values here should be literally equal
                        assert( std::make_tuple( iter->second ) == std::make_tuple( attackValue ) );
                    }
                    else if ( enemyUnit->isArchers() ) {
                        iter->second += attackValue;
                    }
                    else {
                        iter->second = std::max( iter->second, attackValue );
                    }
                }
            }
        }

        return result;
    }

    bool isUnitAbleToApproachPosition( const Battle::Unit * unit, const Battle::Position & pos )
    {
        assert( unit != nullptr );

        // Also consider the next turn, even if this unit has already acted during the current turn
        const uint32_t speed = unit->GetSpeed( false, true );

        // Immovable unit is not taken into account, even if it is already near the given position
        if ( speed == Speed::STANDING ) {
            return false;
        }

        for ( const int32_t nearbyIdx : Battle::Board::GetAroundIndexes( pos ) ) {
            const Battle::Position nearbyPos = Battle::Position::GetReachable( *unit, nearbyIdx, speed );
            if ( nearbyPos.GetHead() == nullptr ) {
                continue;
            }

            assert( nearbyPos.isValidForUnit( unit ) );

            return true;
        }

        return false;
    }

    MeleeAttackOutcome BestAttackOutcome( const Battle::Unit & attacker, const Battle::Unit & defender, const PositionValues & valuesOfAttackPositions,
                                          const double allEnemiesThreat, const std::function<bool( const Battle::Position & )> & posFilter = {} )
    {
        MeleeAttackOutcome bestOutcome;

        std::vector<Battle::Position> aroundDefender;
        aroundDefender.reserve( valuesOfAttackPositions.size() );

        for ( const auto & [pos, dummy] : valuesOfAttackPositions ) {
            const uint32_t dist = Battle::Board::GetDistance( pos, defender.GetPosition() );
            assert( dist > 0 );

            if ( dist != 1 ) {
                continue;
            }

            aroundDefender.push_back( pos );
        }

        // Prefer the positions closest to the current attacker's position
        std::sort( aroundDefender.begin(), aroundDefender.end(), [&attacker]( const Battle::Position & pos1, const Battle::Position & pos2 ) {
            return ( Battle::Board::GetDistance( attacker.GetPosition(), pos1 ) < Battle::Board::GetDistance( attacker.GetPosition(), pos2 ) );
        } );

        // Pick the best position to attack from
        for ( const Battle::Position & pos : aroundDefender ) {
            assert( pos.GetHead() != nullptr );

            if ( posFilter && !posFilter( pos ) ) {
                continue;
            }

            const int32_t posHeadIdx = pos.GetHead()->GetIndex();

            const auto posValueIter = valuesOfAttackPositions.find( pos );
            assert( posValueIter != valuesOfAttackPositions.end() );

            MeleeAttackOutcome current;
            current.attackValue = optimalAttackValue( attacker, defender, pos, allEnemiesThreat );
            current.positionValue = posValueIter->second;
            current.canAttackImmediately = Battle::Board::CanAttackTargetFromPosition( attacker, defender, posHeadIdx );

            // Pick target if either position has improved or unit is higher value at the same position value
            if ( IsOutcomeImproved( current, bestOutcome ) ) {
                bestOutcome.fromIndex = posHeadIdx;
                bestOutcome.attackValue = current.attackValue;
                bestOutcome.positionValue = current.positionValue;
                bestOutcome.canAttackImmediately = current.canAttackImmediately;
            }
        }

        return bestOutcome;
    }

    int32_t findOptimalPositionForSubsequentAttack( Battle::Arena & arena, const Battle::Indexes & path, const Battle::Unit & currentUnit, const Battle::Units & enemies )
    {
        const Battle::Position & currentUnitPos = currentUnit.GetPosition();

        std::vector<std::pair<Battle::Position, double>> pathStepsThreatLevels;
        pathStepsThreatLevels.reserve( path.size() );

        {
            Battle::Position stepPos = currentUnitPos;

            for ( const int32_t stepIdx : path ) {
                if ( currentUnit.isWide() ) {
                    const Battle::Cell * stepPosTailCell = stepPos.GetTail();
                    assert( stepPosTailCell != nullptr );

                    // Reversal is not a movement
                    if ( stepIdx == stepPosTailCell->GetIndex() ) {
                        stepPos.Set( stepIdx, currentUnit.isWide(), !stepPos.isReflect() );

                        continue;
                    }
                }

                stepPos.Set( stepIdx, currentUnit.isWide(), stepPos.isReflect() );

                assert( arena.isPositionReachable( currentUnit, stepPos, true ) );

#ifdef NDEBUG
                (void)arena;
#endif

                pathStepsThreatLevels.emplace_back( stepPos, 0.0 );
            }
        }

        for ( const Battle::Unit * enemy : enemies ) {
            assert( enemy != nullptr );

            // Archers and Flyers are always a threat
            if ( enemy->isFlying() || ( enemy->isArchers() && !enemy->isHandFighting() ) ) {
                continue;
            }

            for ( auto & [stepPos, stepThreatLevel] : pathStepsThreatLevels ) {
                if ( !isUnitAbleToApproachPosition( enemy, stepPos ) ) {
                    continue;
                }

                // Rough estimate: the threat assessment is performed for the current position of the unit, not its new position at this step
                stepThreatLevel += enemy->evaluateThreatForUnit( currentUnit );
            }
        }

        double lowestThreat = 0.0;
        int32_t targetIdx = -1;

        for ( const auto & [stepPos, stepThreatLevel] : pathStepsThreatLevels ) {
            // We need to get as close to the target as possible (taking into account the threat level)
            if ( targetIdx == -1 || stepThreatLevel < lowestThreat || std::fabs( stepThreatLevel - lowestThreat ) < 0.001 ) {
                assert( stepPos.isValidForUnit( currentUnit ) );

                lowestThreat = stepThreatLevel;
                // When moving along the path, the direction of a wide unit at some steps may be reversed in relation to the target one. Detect this and use the proper
                // index.
                targetIdx
                    = ( !currentUnit.isWide() || stepPos.isReflect() == currentUnitPos.isReflect() ) ? stepPos.GetHead()->GetIndex() : stepPos.GetTail()->GetIndex();
            }
        }

        return targetIdx;
    }

    struct CellDistanceInfo
    {
        int32_t idx{ -1 };
        uint32_t dist{ UINT32_MAX };
    };

    CellDistanceInfo findNearestCellNextToUnit( Battle::Arena & arena, const Battle::Unit & currentUnit, const Battle::Unit & target )
    {
        CellDistanceInfo result;

        for ( const int32_t idx : Battle::Board::GetDistanceIndexes( target, currentUnit.isWide() ? 2 : 1 ) ) {
            const Battle::Position pos = Battle::Position::GetPosition( currentUnit, idx );
            if ( pos.GetHead() == nullptr ) {
                continue;
            }

            assert( pos.isValidForUnit( currentUnit ) );

            const uint32_t dist = Battle::Board::GetDistance( pos, target.GetPosition() );
            assert( dist > 0 );

            if ( dist != 1 ) {
                continue;
            }

            if ( !arena.isPositionReachable( currentUnit, pos, false ) ) {
                continue;
            }

            const uint32_t moveDist = arena.CalculateMoveDistance( currentUnit, pos );
            if ( result.idx == -1 || moveDist < result.dist ) {
                result = { idx, moveDist };
            }
        }

        return result;
    }

    int32_t getUnitMovementTarget( Battle::Arena & arena, const Battle::Unit & currentUnit, const int32_t idx )
    {
        // First try to find the position that is reachable on the current turn
        {
            const Battle::Position pos = Battle::Position::GetReachable( currentUnit, idx );
            if ( pos.GetHead() != nullptr ) {
                assert( pos.isValidForUnit( currentUnit ) );

                return pos.GetHead()->GetIndex();
            }
        }

        // If there is no such position, then use the last position on the path to the cell with the specified index
        const Battle::Position dstPos = Battle::Position::GetPosition( currentUnit, idx );
        assert( dstPos.isValidForUnit( currentUnit ) );

        const Battle::Position pos = arena.getClosestReachablePosition( currentUnit, dstPos );
        assert( pos.isValidForUnit( currentUnit ) );

        return pos.GetHead()->GetIndex();
    }

    bool isCommanderCanSpellcast( const Battle::Arena & arena, const HeroBase * commander )
    {
        return commander && ( !commander->isControlHuman() || Settings::Get().BattleAutoSpellcast() ) && commander->HaveSpellBook()
               && !commander->Modes( Heroes::SPELLCASTED ) && !arena.isSpellcastDisabled();
    }

    double commanderMaximumSpellDamageValue( const HeroBase & commander )
    {
        double bestValue = 0;

        for ( const Spell & spell : commander.getAllSpells() ) {
            if ( !spell.isCombat() || !spell.isDamage() ) {
                continue;
            }

            if ( commander.GetSpellPoints() < spell.spellPoints() ) {
                continue;
            }

            bestValue = std::max( bestValue, static_cast<double>( fheroes2::getSpellDamage( spell, commander.GetPower(), &commander ) ) );
        }

        return bestValue;
    }

    Battle::Actions berserkTurn( Battle::Arena & arena, const Battle::Unit & currentUnit )
    {
        assert( currentUnit.Modes( Battle::SP_BERSERKER ) );

        Battle::Actions actions;

        const uint32_t currentUnitUID = currentUnit.GetUID();

        const AI::BerserkerTarget target = AI::getBerserkerTarget( arena, currentUnit );

        // There is no reachable unit in sight, skip the turn
        if ( target.unit == nullptr ) {
            actions.emplace_back( Battle::Command::SKIP, currentUnitUID );

            DEBUG_LOG( DBG_BATTLE, DBG_INFO, currentUnit.GetName() << " skipping the turn" )

            return actions;
        }

        if ( target.cell == -1 ) {
            DEBUG_LOG( DBG_BATTLE, DBG_INFO, currentUnit.GetName() << " under Berserk spell, will shoot" )

            actions.emplace_back( Battle::Command::ATTACK, currentUnitUID, target.unit->GetUID(), -1, -1, 0 );

            DEBUG_LOG( DBG_BATTLE, DBG_INFO, currentUnit.GetName() << " shooting at enemy " << target.unit->GetName() )

            return actions;
        }

        DEBUG_LOG( DBG_BATTLE, DBG_INFO, currentUnit.GetName() << " under Berserk spell, target cell: " << target.cell )

        // The target cell of the movement must be the cell that the unit's head will occupy
        const int32_t moveTargetIdx = getUnitMovementTarget( arena, currentUnit, target.cell );

        if ( target.canAttackThisTurn ) {
            actions.emplace_back( Battle::Command::ATTACK, currentUnitUID, target.unit->GetUID(), ( currentUnit.GetHeadIndex() == moveTargetIdx ? -1 : moveTargetIdx ),
                                  -1, -1 );

            DEBUG_LOG( DBG_BATTLE, DBG_INFO, currentUnit.GetName() << " attacking enemy " << target.unit->GetName() << " from cell " << moveTargetIdx )
        }
        else {
            actions.emplace_back( Battle::Command::MOVE, currentUnitUID, moveTargetIdx );

            DEBUG_LOG( DBG_BATTLE, DBG_INFO, currentUnit.GetName() << " moving to cell " << moveTargetIdx )
        }

        return actions;
    }
}

AI::BerserkerTarget AI::getBerserkerTarget( Battle::Arena & arena, const Battle::Unit & unit )
{
    Battle::Board * board = Battle::Arena::GetBoard();
    assert( board != nullptr );

    const std::vector<Battle::Unit *> nearestUnits = board->GetNearestTroops( &unit, {} );
    assert( !nearestUnits.empty() );

    // A unit under the Berserker spell has no allies, so any adjacent unit forces it to fight in close combat. Unit::isHandFighting() cannot
    // be used here, because the unit may not be under the spell yet, and then it would ignore the adjacent units of its own color.
    const Battle::Indexes aroundIndexes = Battle::Board::GetAroundIndexes( unit );
    const bool isNextToAnyUnit
        = std::any_of( aroundIndexes.begin(), aroundIndexes.end(), []( const int32_t idx ) { return Battle::Board::GetCell( idx )->GetUnit() != nullptr; } );

    // If the berserker is an archer, then just shoot at the nearest unit
    if ( unit.isArchers() && !isNextToAnyUnit ) {
        assert( nearestUnits.front() != nullptr );

        return { nearestUnits.front(), -1, true };
    }

    // First, try to find a unit nearby that can be attacked on this turn
    for ( const Battle::Unit * nearbyUnit : nearestUnits ) {
        assert( nearbyUnit != nullptr );

        const CellDistanceInfo nearestCellInfo = findNearestCellNextToUnit( arena, unit, *nearbyUnit );
        if ( nearestCellInfo.idx == -1 ) {
            continue;
        }

        if ( !Battle::Board::CanAttackTargetFromPosition( unit, *nearbyUnit, nearestCellInfo.idx ) ) {
            continue;
        }

        return { nearbyUnit, nearestCellInfo.idx, true };
    }

    // If there is no unit to attack during this turn, then find the nearest one to try to attack it during subsequent turns
    for ( const Battle::Unit * nearbyUnit : nearestUnits ) {
        assert( nearbyUnit != nullptr );

        const CellDistanceInfo nearestCellInfo = findNearestCellNextToUnit( arena, unit, *nearbyUnit );
        if ( nearestCellInfo.idx == -1 ) {
            continue;
        }

        return { nearbyUnit, nearestCellInfo.idx, false };
    }

    return {};
}

AI::BattlePlanner & AI::BattlePlanner::Get()
{
    static BattlePlanner ai;
    return ai;
}

void AI::BattlePlanner::battleBegins()
{
    _currentTurnNumber = 0;
    _numberOfRemainingTurnsWithoutDeaths = MAX_TURNS_WITHOUT_DEATHS;
    _attackerForceTotalNumberOfDeadUnits = 0;
    _defenderForceTotalNumberOfDeadUnits = 0;
}

void AI::BattlePlanner::BattleTurn( Battle::Arena & arena, const Battle::Unit & currentUnit, Battle::Actions & actions )
{
    // Return immediately if our limit of turns has been exceeded
    if ( isLimitOfTurnsExceeded( arena, actions ) ) {
        return;
    }

    const Battle::Actions plannedActions = planUnitTurn( arena, currentUnit );
    actions.insert( actions.end(), plannedActions.begin(), plannedActions.end() );
}

bool AI::BattlePlanner::isLimitOfTurnsExceeded( const Battle::Arena & arena, Battle::Actions & actions )
{
    const PlayerColor currentColor = arena.GetCurrentColor();

    // Not the attacker's turn, no further checks
    if ( currentColor != arena.getAttackingArmyColor() ) {
        return false;
    }

    const uint32_t currentTurnNumber = arena.GetTurnNumber();
    assert( currentTurnNumber > 0 );

    // This is the beginning of a new turn and we still haven't gone beyond the limit on the number of turns without deaths
    if ( currentTurnNumber > _currentTurnNumber && _numberOfRemainingTurnsWithoutDeaths > 0 ) {
        auto prevNumbersOfDeadUnits = std::tie( _attackerForceTotalNumberOfDeadUnits, _defenderForceTotalNumberOfDeadUnits );
        const auto currNumbersOfDeadUnits
            = std::make_tuple( arena.getAttackingForce().getTotalNumberOfDeadUnits(), arena.getDefendingForce().getTotalNumberOfDeadUnits() );

        // Either we don't have numbers of dead units from the previous turn, or there were changes in these numbers compared
        // to the previous turn, reset the counter
        if ( _currentTurnNumber == 0 || currentTurnNumber - _currentTurnNumber != 1 || prevNumbersOfDeadUnits != currNumbersOfDeadUnits ) {
            prevNumbersOfDeadUnits = currNumbersOfDeadUnits;

            _numberOfRemainingTurnsWithoutDeaths = MAX_TURNS_WITHOUT_DEATHS;
        }
        // No changes in numbers of dead units compared to the previous turn, decrease the counter of the remaining turns
        else {
            _numberOfRemainingTurnsWithoutDeaths -= 1;
        }

        _currentTurnNumber = currentTurnNumber;
    }

    // We have gone beyond the limit on the number of turns without deaths and have to stop
    if ( _numberOfRemainingTurnsWithoutDeaths == 0 ) {
        // If this is an auto combat (and not a quick combat, because the battle UI is present), then turn it off until the end of the battle
        if ( arena.AutoCombatInProgress() && Battle::Arena::GetInterface() != nullptr ) {
            assert( arena.CanToggleAutoCombat() );

            actions.emplace_back( Battle::Command::TOGGLE_AUTO_COMBAT, static_cast<std::underlying_type_t<PlayerColor>>( currentColor ) );

            DEBUG_LOG( DBG_BATTLE, DBG_INFO, Color::String( currentColor ) << " has used up the limit of turns without deaths, auto combat is turned off" )
        }
        // Otherwise the attacker's hero should retreat
        else {
            assert( arena.CanRetreatOpponent( currentColor ) && arena.GetCurrentCommander() != nullptr );

            actions.emplace_back( Battle::Command::RETREAT );

            DEBUG_LOG( DBG_BATTLE, DBG_INFO,
                       Color::String( currentColor ) << " has used up the limit of turns without deaths, " << arena.GetCurrentCommander()->GetName() << " retreats" )
        }

        return true;
    }

    return false;
}

Battle::Actions AI::BattlePlanner::planUnitTurn( Battle::Arena & arena, const Battle::Unit & currentUnit )
{
    if ( currentUnit.Modes( Battle::SP_BERSERKER ) ) {
        return berserkTurn( arena, currentUnit );
    }

    Battle::Actions actions;

    // Step 1. Analyze current battle state and update variables
    analyzeBattleState( arena, currentUnit );

    DEBUG_LOG( DBG_BATTLE, DBG_INFO, currentUnit.GetName() << " begin the turn, color: " << Color::String( _myColor ) )

    // Step 2. Check retreat/surrender condition
    const Heroes * actualHero = dynamic_cast<const Heroes *>( _commander );
    if ( actualHero ) {
        enum class Outcome
        {
            ContinueBattle,
            Retreat,
            Surrender
        };

        const Outcome outcome = [this, &arena, actualHero]() {
            if ( !_considerRetreat ) {
                return Outcome::ContinueBattle;
            }

            // Human-controlled heroes should not retreat or surrender during auto/quick combat
            if ( actualHero->isControlHuman() ) {
                return Outcome::ContinueBattle;
            }

            const int gameDifficulty = Game::getDifficulty();

            // TODO: consider taking speed/turn order into account in the future
            if ( _myArmyStrength * Difficulty::getArmyStrengthRatioForAIRetreat( gameDifficulty ) >= _enemyArmyStrength ) {
                return Outcome::ContinueBattle;
            }

            const bool hasValuableArtifacts = [actualHero]() {
                const BagArtifacts & artifactsBag = actualHero->GetBagArtifacts();

                return std::any_of( artifactsBag.begin(), artifactsBag.end(), []( const Artifact & art ) {
                    const fheroes2::ArtifactData & artifactData = fheroes2::getArtifactData( art.GetID() );

                    return std::any_of( artifactData.bonuses.begin(), artifactData.bonuses.end(),
                                        []( const fheroes2::ArtifactBonus & bonus ) { return bonus.type != fheroes2::ArtifactBonusType::NONE; } );
                } );
            }();

            const Kingdom & kingdom = actualHero->GetKingdom();

            const bool isAbleToSurrender = [this, &arena, &kingdom]() {
                if ( !arena.CanSurrenderOpponent( _myColor ) ) {
                    return false;
                }

                return kingdom.AllowPayment( { Resource::GOLD, arena.getForce( _myColor ).GetSurrenderCost() } );
            }();

            const bool isPossibleToReHire = [actualHero, &kingdom]() {
                // If the hero is not the last in his kingdom, then we will assume that there is a possibility of re-hiring - even if there are no castles in the
                // kingdom, one of the remaining heroes can capture an enemy castle
                const VecHeroes & heroes = kingdom.GetHeroes();
                if ( heroes.size() > 1 ) {
                    return true;
                }

                assert( heroes.size() == 1 && heroes.at( 0 ) == actualHero );

                // Otherwise, if this hero is the last one, and there are no castles in the kingdom, then it will be impossible to re-hire this hero
                const VecCastles & castles = kingdom.GetCastles();
                if ( castles.empty() ) {
                    return false;
                }

                // Otherwise, if this hero is defending the last castle, then it will be impossible to re-hire this hero
                const Castle * castle = actualHero->inCastle();
                if ( castle && castles.size() == 1 ) {
                    assert( castles.at( 0 ) == castle );

                    return false;
                }

                // Otherwise, assume that there is a possibility of re-hiring
                return true;
            }();

            const int minHeroTotalPrimarySkillLevelForRetreat = 10;

            if ( !arena.CanRetreatOpponent( _myColor ) ) {
                if ( !isAbleToSurrender ) {
                    return Outcome::ContinueBattle;
                }

                // If the hero has valuable artifacts, he should surrender so that these artifacts do not end up at the disposal of the enemy, especially in the case
                // of an alliance war
                if ( hasValuableArtifacts ) {
                    return Outcome::Surrender;
                }

                // Otherwise, if this hero cannot be rehired, then there is no point in surrendering
                if ( !isPossibleToReHire ) {
                    return Outcome::ContinueBattle;
                }

                // Otherwise, if this hero is relatively experienced, then he should surrender so that he can be hired again later
                if ( actualHero->getTotalPrimarySkillLevel() >= minHeroTotalPrimarySkillLevelForRetreat ) {
                    return Outcome::Surrender;
                }

                // Otherwise, there is no point in surrendering
                return Outcome::ContinueBattle;
            }

            // If the hero has valuable artifacts, he should retreat so that these artifacts do not end up at the disposal of the enemy, especially in the case of an
            // alliance war
            if ( hasValuableArtifacts ) {
                return Outcome::Retreat;
            }

            // Otherwise, if this hero cannot be rehired, then there is no point in retreating
            if ( !isPossibleToReHire ) {
                return Outcome::ContinueBattle;
            }

            // Otherwise, if this hero is relatively experienced, then he should retreat so that he can be hired again later
            if ( actualHero->getTotalPrimarySkillLevel() >= minHeroTotalPrimarySkillLevelForRetreat ) {
                return Outcome::Retreat;
            }

            // Otherwise, there is no point in retreating or surrendering
            return Outcome::ContinueBattle;
        }();

        const auto farewellSpellcast = [this, &arena, &currentUnit, &actions]() {
            if ( !isCommanderCanSpellcast( arena, _commander ) ) {
                return;
            }

            // Cast a spell with maximum damage
            const SpellSelection & bestSpell = selectBestSpell( arena, currentUnit, true );
            if ( bestSpell.spellID == -1 ) {
                return;
            }

            if ( bestSpell.destinationCell >= 0 ) {
                actions.emplace_back( Battle::Command::SPELLCAST, bestSpell.spellID, bestSpell.cell, bestSpell.destinationCell );
            }
            else {
                actions.emplace_back( Battle::Command::SPELLCAST, bestSpell.spellID, bestSpell.cell );
            }

            DEBUG_LOG( DBG_BATTLE, DBG_INFO,
                       arena.GetCurrentCommander()->GetName() << " casts " << Spell( bestSpell.spellID ).GetName() << " on cell " << bestSpell.cell )
        };

        switch ( outcome ) {
        case Outcome::ContinueBattle:
            break;
        case Outcome::Retreat:
            farewellSpellcast();

            actions.emplace_back( Battle::Command::RETREAT );

            DEBUG_LOG( DBG_BATTLE, DBG_INFO, arena.GetCurrentCommander()->GetName() << " retreats" )

            return actions;
        case Outcome::Surrender:
            farewellSpellcast();

            actions.emplace_back( Battle::Command::SURRENDER );

            DEBUG_LOG( DBG_BATTLE, DBG_INFO, arena.GetCurrentCommander()->GetName() << " surrenders" )

            return actions;
        default:
            assert( 0 );
            break;
        }
    }

    // Step 3. Calculate spell heuristics
    if ( isCommanderCanSpellcast( arena, _commander ) ) {
        const SpellSelection & bestSpell = selectBestSpell( arena, currentUnit, false );

        if ( bestSpell.spellID != -1 ) {
            if ( bestSpell.destinationCell >= 0 ) {
                actions.emplace_back( Battle::Command::SPELLCAST, bestSpell.spellID, bestSpell.cell, bestSpell.destinationCell );
            }
            else {
                actions.emplace_back( Battle::Command::SPELLCAST, bestSpell.spellID, bestSpell.cell );
            }

            DEBUG_LOG( DBG_BATTLE, DBG_INFO,
                       arena.GetCurrentCommander()->GetName() << " casts " << Spell( bestSpell.spellID ).GetName() << " on cell " << bestSpell.cell )

            return actions;
        }
    }

    // Step 4. Current unit decision tree
    const size_t actionsSize = actions.size();

    if ( currentUnit.isArchers() ) {
        const Battle::Actions archerActions = archerDecision( arena, currentUnit );
        actions.insert( actions.end(), archerActions.begin(), archerActions.end() );
    }
    else {
        // Melee unit decision tree (both flyers and walkers)
        BattleTargetPair target;

        // Determine unit target or cell to move to
        target = meleeUnitOffense( arena, currentUnit );

        // Melee unit final stage - add actions to the queue
        if ( target.cell != -1 ) {
            // The target cell of the movement must be the cell that the unit's head will occupy
            const int32_t moveTargetIdx = getUnitMovementTarget( arena, currentUnit, target.cell );

            if ( target.unit ) {
                const Battle::Position attackPos = Battle::Position::GetReachable( currentUnit, moveTargetIdx );
                assert( attackPos.isValidForUnit( currentUnit ) );

                const auto [attackTargetIdx, attackDirection] = optimalAttackVector( currentUnit, *target.unit, attackPos );

                actions.emplace_back( Battle::Command::ATTACK, currentUnit.GetUID(), target.unit->GetUID(),
                                      ( currentUnit.GetHeadIndex() == moveTargetIdx ? -1 : moveTargetIdx ), attackTargetIdx, static_cast<int>( attackDirection ) );

                DEBUG_LOG( DBG_BATTLE, DBG_INFO,
                           currentUnit.GetName() << " attacking enemy " << target.unit->GetName() << " from cell " << moveTargetIdx << ", attack vector: "
                                                 << Battle::Board::GetIndexDirection( attackTargetIdx, Battle::Board::GetReflectDirection( attackDirection ) ) << " -> "
                                                 << attackTargetIdx << ", threat level: " << target.unit->evaluateThreatForUnit( currentUnit ) )
            }
            else if ( currentUnit.GetHeadIndex() != moveTargetIdx ) {
                actions.emplace_back( Battle::Command::MOVE, currentUnit.GetUID(), moveTargetIdx );

                DEBUG_LOG( DBG_BATTLE, DBG_INFO, currentUnit.GetName() << " moving to cell " << moveTargetIdx )
            }
            // Else skip the turn
        }
        // Else skip the turn
    }

    // No action was taken, skip the turn
    if ( actions.size() == actionsSize ) {
        actions.emplace_back( Battle::Command::SKIP, currentUnit.GetUID() );

        DEBUG_LOG( DBG_BATTLE, DBG_INFO, currentUnit.GetName() << " skipping the turn" )
    }

    return actions;
}

void AI::BattlePlanner::analyzeBattleState( const Battle::Arena & arena, const Battle::Unit & currentUnit )
{
    _myColor = currentUnit.GetCurrentColor();
    _commander = arena.getCommander( _myColor );

    const Battle::Force & friendlyForce = arena.getForce( _myColor );
    const Battle::Force & enemyForce = arena.getEnemyForce( _myColor );

    // Friendly and enemy army analysis
    _myArmyStrength = 0;
    _enemyArmyStrength = 0;
    _myShootersStrength = 0;
    _enemyShootersStrength = 0;
    _myRangedUnitsOnly = 0;
    _enemyRangedUnitsOnly = 0;
    _myArmyAverageSpeed = 0;
    _enemyAverageSpeed = 0;
    _enemySpellStrength = 0;
    _attackingCastle = false;
    _defendingCastle = false;
    _considerRetreat = false;
    _defensiveTactics = false;
    _cautiousOffensive = false;
    _avoidStackingUnits = false;

    if ( enemyForce.empty() ) {
        return;
    }

    double sumEnemyStr = 0.0;
    double areaAttackThreat = 0.0;

    for ( const Battle::Unit * unit : enemyForce ) {
        assert( unit != nullptr );

        if ( !unit->isValid() ) {
            continue;
        }

        const double unitStr = unit->GetStrength();

        _enemyArmyStrength += unitStr;

        if ( unit->isArchers() && !unit->isImmovable() ) {
            _enemyRangedUnitsOnly += unitStr;
            if ( unit->isAbilityPresent( fheroes2::MonsterAbilityType::AREA_SHOT ) && !unit->isHandFighting() ) {
                areaAttackThreat += unitStr;
            }
        }

        // The average speed is weighted by the troop strength
        _enemyAverageSpeed += unit->GetSpeed( false, true ) * unitStr;

        sumEnemyStr += unitStr;
    }

    _enemyShootersStrength = _enemyRangedUnitsOnly;

    if ( sumEnemyStr > 0.0 ) {
        _enemyAverageSpeed /= sumEnemyStr;
    }

    if ( areaAttackThreat / sumEnemyStr > 0.1 ) {
        _avoidStackingUnits = true;
    }

    uint32_t initialUnitCount = 0;
    double sumArmyStr = 0.0;

    for ( const Battle::Unit * unit : friendlyForce ) {
        assert( unit != nullptr );

        // Do not check isValid() here to handle dead troops

        const uint32_t count = unit->GetCount();
        const uint32_t dead = unit->GetDead();

        // Count all valid troops in army (both alive and dead)
        if ( count > 0 || dead > 0 ) {
            ++initialUnitCount;
        }

        const double unitStr = unit->GetStrength();

        // The average speed is weighted by the troop strength
        _myArmyAverageSpeed += unit->GetSpeed( false, true ) * unitStr;

        sumArmyStr += unitStr;

        // Dead unit: trigger retreat condition and skip strength calculation
        if ( count == 0 && dead > 0 ) {
            _considerRetreat = true;
            continue;
        }

        _myArmyStrength += unitStr;

        if ( unit->isArchers() && !unit->isImmovable() ) {
            _myRangedUnitsOnly += unitStr;
        }
    }

    _myShootersStrength = _myRangedUnitsOnly;

    if ( sumArmyStr > 0.0 ) {
        _myArmyAverageSpeed /= sumArmyStr;
    }

    _considerRetreat = _considerRetreat || initialUnitCount < 4;

    // Add castle siege (and battle arena) modifiers
    const Castle * castle = Battle::Arena::GetCastle();

    // Mark as castle siege only if any tower is present. If no towers present then nothing to defend and most likely all walls are destroyed as well.
    if ( castle && Battle::Arena::isAnyTowerPresent() ) {
        const bool attackerIgnoresCover = [&arena]() {
            const HeroBase * commander = arena.getAttackingForce().GetCommander();
            assert( commander != nullptr );

            if ( commander->GetBagArtifacts().isArtifactBonusPresent( fheroes2::ArtifactBonusType::NO_SHOOTING_PENALTY ) ) {
                return true;
            }

            if ( commander->GetLevelSkill( Skill::Secondary::ARCHERY ) != Skill::Level::NONE ) {
                return true;
            }

            return false;
        }();

        const auto getTowerStrength = []( const Battle::Tower * tower ) { return ( tower && tower->isValid() ) ? tower->GetStrength() : 0; };

        double towerStr = getTowerStrength( Battle::Arena::GetTower( Battle::TowerType::TWR_CENTER ) );
        towerStr += getTowerStrength( Battle::Arena::GetTower( Battle::TowerType::TWR_LEFT ) );
        towerStr += getTowerStrength( Battle::Arena::GetTower( Battle::TowerType::TWR_RIGHT ) );

        DEBUG_LOG( DBG_BATTLE, DBG_TRACE, "- Castle strength: " << towerStr )

        // Tower strength can't be negative. If this assertion triggers something is wrong with the logic above.
        assert( towerStr >= 0 );

        if ( _myColor == castle->GetColor() ) {
            _defendingCastle = true;
            _myShootersStrength += towerStr;

            if ( !attackerIgnoresCover ) {
                _enemyShootersStrength /= 1 + ( GameStatic::getCastleWallRangedPenalty() / 100.0 );
            }
        }
        else {
            _attackingCastle = true;
            _enemyShootersStrength += towerStr;

            if ( !attackerIgnoresCover ) {
                _myShootersStrength /= 1 + ( GameStatic::getCastleWallRangedPenalty() / 100.0 );
            }
        }
    }

    // Calculate each hero spell strength and add it to shooter values after castle modifiers were applied
    if ( _commander && _myShootersStrength > 1 ) {
        _myShootersStrength += commanderMaximumSpellDamageValue( *_commander );
    }

    const HeroBase * enemyCommander = arena.getEnemyCommander( _myColor );
    if ( enemyCommander ) {
        _enemySpellStrength = enemyCommander->GetMagicStrategicValue( _myArmyStrength );
        _enemyShootersStrength += commanderMaximumSpellDamageValue( *enemyCommander );
    }

    assert( _myArmyStrength > 0.0 && _enemyArmyStrength > 0.0 );

    // Keep troop strength on the original tactical scale for the decision to
    // guard our shooters. Spells and retreat decisions use the engine model.
    const auto rangedPower = []( const Battle::Force & force, const HeirsAI::Value towers, const bool siegeAttacker ) {
        HeirsAI::Value ranged = 0;
        HeirsAI::Value total = 0;
        for ( const Battle::Unit * unit : force ) {
            if ( !unit->isValid() )
                continue;
            const auto target = evaluateStack( *unit );
            total += target.stack.raw();
            if ( target.armed && !target.disabled && !target.hostileMagic )
                ranged += target.stack.raw();
        }
        const HeroBase * hero = force.GetCommander();
        const int archery = hero ? hero->GetLevelSkill( Skill::Secondary::ARCHERY ) : 0;
        if ( siegeAttacker && !archery && hero && !hero->GetBagArtifacts().isArtifactBonusPresent( fheroes2::ArtifactBonusType::NO_SHOOTING_PENALTY ) )
            ranged /= 2;
        constexpr float factors[]{ 1, 1.1f, 1.25f, 1.5f };
        ranged = static_cast<HeirsAI::Value>( static_cast<float>( ranged + towers ) * factors[std::clamp( archery, 0, 3 )] );
        return std::make_pair( ranged, total );
    };

    HeirsAI::Value towerPower = 0;
    if ( castle && ( _defendingCastle || _attackingCastle ) ) {
        const auto active = []( const Battle::TowerType type ) {
            const auto * tower = Battle::Arena::GetTower( type );
            return tower && tower->isValid();
        };
        if ( active( Battle::TowerType::TWR_CENTER ) ) {
            const int sides = active( Battle::TowerType::TWR_LEFT ) + active( Battle::TowerType::TWR_RIGHT );
            const int base = HeirsAI::towerArchers( *castle );
            towerPower = static_cast<HeirsAI::Value>( ( base + sides * ( base / 2 ) ) * 300 * ( 1.0 + castle->GetLevelMageGuild() * 0.1 ) );
        }
    }
    const auto [ourBows, ourForce] = rangedPower( friendlyForce, _defendingCastle ? towerPower : 0, _attackingCastle );
    const auto theirBows = rangedPower( enemyForce, _attackingCastle ? towerPower : 0, _defendingCastle ).first;
    _defensiveTactics = !currentUnit.isFlying() && ourBows > ( ourForce + 4 ) / 5 && ourBows >= theirBows;
    const double enemyArcherRatio = _enemyShootersStrength / _enemyArmyStrength;

    // If an offensive tactic is chosen, then this means that, most likely, the enemy has more shooters, which means that we should try to attack the enemy and
    // neutralize his shooters as quickly as possible. A cautious offensive tactics can be chosen only if our army is fighting an enemy army that has limited
    // distance attack capabilities.
    _cautiousOffensive = ( enemyArcherRatio < 0.15 );

    DEBUG_LOG( DBG_BATTLE, DBG_INFO,
               ( _defensiveTactics ? "Defensive" : ( _cautiousOffensive ? "Cautious offensive" : "Offensive" ) )
                   << " tactics have been chosen. Army strength: " << _myArmyStrength << ", shooters strength: " << _myShootersStrength
                   << ", enemy army strength: " << _enemyArmyStrength << ", enemy shooters strength: " << _enemyShootersStrength )
}

Battle::Actions AI::BattlePlanner::archerDecision( Battle::Arena & arena, const Battle::Unit & currentUnit ) const
{
    Battle::Actions actions;

    // Current unit can be under the influence of the Hypnotize spell
    const Battle::Units enemies( arena.getEnemyForce( _myColor ).getUnits(), Battle::Units::REMOVE_INVALID_UNITS_AND_SPECIFIED_UNIT, &currentUnit );

    const bool blocked = currentUnit.isHandFighting();
    const bool cloud = !blocked && currentUnit.isAbilityPresent( fheroes2::MonsterAbilityType::AREA_SHOT );
    const Battle::Unit * target = nullptr;
    HeirsAI::BattleTarget::Rank highest{};
    float bestCloud = std::numeric_limits<float>::lowest();

    for ( const Battle::Unit * enemy : enemies ) {
        if ( blocked && !Battle::Unit::isHandFighting( currentUnit, *enemy ) )
            continue;
        if ( cloud ) {
            const float score = scoreCloud( arena, currentUnit, *enemy );
            if ( score > bestCloud ) {
                target = enemy;
                bestCloud = score;
            }
            continue;
        }
        const auto rank = evaluateStack( *enemy ).attack( referenceCell( currentUnit ), true, blocked, false );
        if ( !target || highest < rank ) {
            target = enemy;
            highest = rank;
        }
    }

    if ( target ) {
        actions.emplace_back( Battle::Command::ATTACK, currentUnit.GetUID(), target->GetUID(), -1, blocked ? -1 : referenceCell( *target ), blocked ? -1 : 0 );
    }

    return actions;
}

double AI::BattlePlanner::getMeleeBestOutcome( Battle::Arena & arena, const Battle::Unit & currentUnit, const Battle::Units & enemies, BattleTargetPair & bestTarget )
{
    const PositionValues valuesOfAttackPositions = evaluatePotentialAttackPositions( arena, currentUnit );

    MeleeAttackOutcome bestOutcome;

    const double allEnemiesThreat = std::accumulate( enemies.begin(), enemies.end(), 0.0, [&currentUnit]( const double total, const Battle::Unit * unit ) {
        return total + unit->evaluateThreatForUnit( currentUnit );
    } );

    for ( const Battle::Unit * enemy : enemies ) {
        assert( enemy != nullptr );

        const MeleeAttackOutcome outcome = BestAttackOutcome( currentUnit, *enemy, valuesOfAttackPositions, allEnemiesThreat );

        if ( !outcome.canAttackImmediately ) {
            continue;
        }

        const auto rank = [&currentUnit]( const Battle::Unit & unit ) {
            return evaluateStack( unit ).attack( referenceCell( currentUnit ), false, false, currentUnit.GetID() == Monster::GHOST );
        };
        if ( !bestTarget.unit || rank( *enemy ) > rank( *bestTarget.unit ) ) {
            bestOutcome = outcome;

            bestTarget.cell = outcome.fromIndex;
            bestTarget.unit = enemy;

            DEBUG_LOG( DBG_BATTLE, DBG_TRACE,
                       "- Set attack priority on " << enemy->GetName() << ", attack value: " << outcome.attackValue << ", position value: " << outcome.positionValue )
        }
    }

    return bestOutcome.attackValue;
}

AI::BattleTargetPair AI::BattlePlanner::meleeUnitOffense( Battle::Arena & arena, const Battle::Unit & currentUnit ) const
{
    // Current unit can be under the influence of the Hypnotize spell
    const Battle::Units enemies( arena.getEnemyForce( _myColor ).getUnits(), Battle::Units::REMOVE_INVALID_UNITS_AND_SPECIFIED_UNIT, &currentUnit );

    BattleTargetPair target;

    // 1. Choose the best target within reach, if any
    {
        getMeleeBestOutcome( arena, currentUnit, enemies, target );

        if ( target.unit ) {
            DEBUG_LOG( DBG_BATTLE, DBG_INFO, currentUnit.GetName() << " attacking " << target.unit->GetName() << " from cell " << target.cell )

            return target;
        }
    }

    if ( _defensiveTactics )
        return meleeUnitDefense( arena, currentUnit );

    // Preserve native path legality and moat checks. Among enemies with a route,
    // prefer active archers, then walkers, then flyers, breaking ties by proximity.
    HeirsAI::BattleTarget::Rank best{};
    for ( const Battle::Unit * enemy : enemies ) {
        const auto rank = evaluateStack( *enemy ).approach( referenceCell( currentUnit ) );
        if ( target.cell != -1 && rank <= best )
            continue;
        const CellDistanceInfo next = findNearestCellNextToUnit( arena, currentUnit, *enemy );
        if ( next.idx < 0 || next.dist == 0 )
            continue;
        const Battle::Position pos = Battle::Position::GetPosition( currentUnit, next.idx );
        const Battle::Indexes path = arena.GetPath( currentUnit, pos );
        if ( path.empty() )
            continue;
        best = rank;
        const Castle * castle = Battle::Arena::GetCastle();
        const bool stopAtMoat = castle && castle->isBuild( BUILD_MOAT ) && Battle::Board::isMoatIndex( path.back(), currentUnit );
        target.cell = _cautiousOffensive && !stopAtMoat ? findOptimalPositionForSubsequentAttack( arena, path, currentUnit, enemies ) : path.back();
    }

    if ( target.cell != -1 )
        return target;

    // 3. Try to get closer to the castle walls during the siege
    if ( _attackingCastle ) {
        uint32_t shortestDist = UINT32_MAX;

        for ( const int32_t cellIdx : cellsUnderWallsIndexes ) {
            const Battle::Position pos = Battle::Position::GetPosition( currentUnit, cellIdx );

            if ( !arena.isPositionReachable( currentUnit, pos, false ) ) {
                continue;
            }

            assert( pos.isValidForUnit( currentUnit ) );

            const uint32_t moveDist = arena.CalculateMoveDistance( currentUnit, pos );
            if ( target.cell == -1 || moveDist < shortestDist ) {
                shortestDist = moveDist;

                target.cell = cellIdx;
            }
        }

        if ( target.cell != -1 ) {
            DEBUG_LOG( DBG_BATTLE, DBG_INFO, currentUnit.GetName() << " moving towards castle walls, target cell: " << target.cell )
        }
    }

    return target;
}

AI::BattleTargetPair AI::BattlePlanner::meleeUnitDefense( Battle::Arena & arena, const Battle::Unit & currentUnit ) const
{
    BattleTargetPair target;

    const PositionValues valuesOfAttackPositions = evaluatePotentialAttackPositions( arena, currentUnit );

    const Battle::Units friendly( arena.getForce( _myColor ).getUnits(), Battle::Units::REMOVE_INVALID_UNITS_AND_SPECIFIED_UNIT, &currentUnit );
    // Current unit can be under the influence of the Hypnotize spell
    const Battle::Units enemies( arena.getEnemyForce( _myColor ).getUnits(), Battle::Units::REMOVE_INVALID_UNITS_AND_SPECIFIED_UNIT, &currentUnit );

    const double allEnemiesThreat = std::accumulate( enemies.begin(), enemies.end(), 0.0, [&currentUnit]( const double total, const Battle::Unit * unit ) {
        return total + unit->evaluateThreatForUnit( currentUnit );
    } );

    // 1. Cover our archers and attack enemy units blocking them, if there are any. Units whose affiliation has been changed should not cover the archers, because
    // such units will block them instead of covering them.
    if ( currentUnit.GetArmyColor() == _myColor ) {
        const bool isAnyEnemyCanBeAttackedImmediately
            = std::any_of( enemies.begin(), enemies.end(), [&currentUnit, &valuesOfAttackPositions, allEnemiesThreat]( const Battle::Unit * enemy ) {
                  assert( enemy != nullptr );

                  const MeleeAttackOutcome outcome = BestAttackOutcome( currentUnit, *enemy, valuesOfAttackPositions, allEnemiesThreat );

                  return outcome.canAttackImmediately;
              } );

        // If the army has only one stack of archers, then there is no question about which stack to cover. If the army has three or more stacks of archers, then,
        // most likely, melee units will be able to cover these stacks only partially. In the case of two stacks of archers, the question arises: in which cases we
        // should try to cover both stacks, but partially, and in which cases we should cover just one stack, but completely.
        //
        // In the current implementation, if the value of one of these archer stacks is 2 or more times greater than the value of the other, then it is worth using
        // all melee units to create a more reliable cover for more powerful stack of archers.
        //
        // In the case of two stacks of archers, AI will tend to initially place them on the edges of the battlefield. Thus, for melee units, the maximum distance to
        // the stack of archers will be approximately 5 tiles. To fulfill the above condition, a distance of 5 tiles should give a penalty of 1/3 of the total value
        // of the archer stacks.
        //
        // For example, suppose we have one stack of archers with the value of 200 on the tile with the index of 0, and another stack of archers with the value of 100
        // on the tile with the index of 88. In this case, a melee unit from the tile with the index of 66 should overcome about 5 tiles in order to reach the more
        // powerful stack of archers, but it should overcome just 1 tile to reach the less powerful stack. The penalty for each tile passed in its case will be
        // calculated as (200 + 100) / 15 = 20, and after the penalty is applied, the value of the more powerful stack of archers will be 200 - 20 * 5 = 100, and the
        // value of the less powerful stack will be 100 - 20 * 1 = 80, therefore, this melee unit will go to cover the more powerful stack of archers.
        //
        // However, if the strength of the archer stacks is comparable, for example, 150 vs 100, the penalty for each tile passed will be (150 + 100) / 15 = 16.66,
        // and after the penalty is applied, the value of the more powerful stack of archers will be 150 - 16.66 * 5 = 66,7, and the value of the less powerful stack
        // will be 100 - 16.66 * 1 = 83.34, therefore, this melee unit will go to cover the less powerful stack of archers, and both stacks will be only partially
        // covered.
        const double defenseDistanceModifier = _myRangedUnitsOnly / 15.0;

        double bestArcherValue = std::numeric_limits<double>::lowest();

        for ( const Battle::Unit * frnd : friendly ) {
            assert( frnd != nullptr );

            if ( !frnd->isArchers() ) {
                continue;
            }

            const CellDistanceInfo bestCoverCellInfo = [&arena, &currentUnit, avoidStackingUnits = _avoidStackingUnits, frnd]() -> CellDistanceInfo {
                const Battle::Indexes nearbyIndexes = [&currentUnit, avoidStackingUnits, frnd]() {
                    Battle::Indexes result;
                    result.reserve( 8 );

                    const std::array<Battle::CellDirection, 6> priorityDirections = [&currentUnit, frnd]() -> std::array<Battle::CellDirection, 6> {
                        const bool preferToCoverFromTheSide = [&currentUnit, frnd]() {
                            // If the covering unit is not a wide unit, then using this unit to cover the shooter from the side does not give any advantage
                            if ( !currentUnit.isWide() ) {
                                return false;
                            }

                            // It is always better to use wide units to cover wide shooters from the sides
                            if ( frnd->isWide() ) {
                                return true;
                            }

                            assert( Battle::Board::isValidIndex( frnd->GetHeadIndex() ) );

                            // If an ordinary shooter is located on a tile that protrudes sideways, then using a wide unit to cover this shooter from the side does
                            // not give any advantage
                            if ( frnd->isReflect() ) {
                                return ( ( frnd->GetHeadIndex() / Battle::Board::widthInCells ) % 2 == 1 );
                            }

                            return ( ( frnd->GetHeadIndex() / Battle::Board::widthInCells ) % 2 == 0 );
                        }();

                        if ( preferToCoverFromTheSide ) {
                            if ( frnd->isReflect() ) {
                                return { Battle::CellDirection::TOP_LEFT,  Battle::CellDirection::BOTTOM_LEFT,  Battle::CellDirection::LEFT,
                                         Battle::CellDirection::TOP_RIGHT, Battle::CellDirection::BOTTOM_RIGHT, Battle::CellDirection::RIGHT };
                            }

                            return { Battle::CellDirection::TOP_RIGHT, Battle::CellDirection::BOTTOM_RIGHT, Battle::CellDirection::RIGHT,
                                     Battle::CellDirection::TOP_LEFT,  Battle::CellDirection::BOTTOM_LEFT,  Battle::CellDirection::LEFT };
                        }

                        if ( frnd->isReflect() ) {
                            return { Battle::CellDirection::LEFT,      Battle::CellDirection::TOP_LEFT,     Battle::CellDirection::BOTTOM_LEFT,
                                     Battle::CellDirection::TOP_RIGHT, Battle::CellDirection::BOTTOM_RIGHT, Battle::CellDirection::RIGHT };
                        }

                        return { Battle::CellDirection::RIGHT,    Battle::CellDirection::TOP_RIGHT,   Battle::CellDirection::BOTTOM_RIGHT,
                                 Battle::CellDirection::TOP_LEFT, Battle::CellDirection::BOTTOM_LEFT, Battle::CellDirection::LEFT };
                    }();

                    for ( const int32_t idx : std::array<int32_t, 2>{ frnd->GetHeadIndex(), frnd->GetTailIndex() } ) {
                        if ( !Battle::Board::isValidIndex( idx ) ) {
                            continue;
                        }

                        for ( const Battle::CellDirection dir : priorityDirections ) {
                            if ( !Battle::Board::isValidDirection( idx, dir ) ) {
                                continue;
                            }

                            int32_t nearbyIdx = Battle::Board::GetIndexDirection( idx, dir );

                            if ( avoidStackingUnits ) {
                                // In this mode, the covering units should not be positioned close to the shooter or to each other. Let's try to position the covering
                                // unit one cell further away, and if this fails, then ignore this position.
                                if ( !Battle::Board::isValidDirection( nearbyIdx, dir ) ) {
                                    continue;
                                }

                                nearbyIdx = Battle::Board::GetIndexDirection( nearbyIdx, dir );

                                if ( currentUnit.isWide() ) {
                                    // If the shooter is covered in front by a wide unit, then this unit should be located one more cell further away.
                                    if ( dir == ( frnd->isReflect() ? Battle::CellDirection::LEFT : Battle::CellDirection::RIGHT ) ) {
                                        if ( !Battle::Board::isValidDirection( nearbyIdx, dir ) ) {
                                            continue;
                                        }

                                        nearbyIdx = Battle::Board::GetIndexDirection( nearbyIdx, dir );
                                    }
                                    // If a wide unit covers a shooter from behind (which is rare, but it can happen) it is necessary to check that the covering unit
                                    // will not be located close to the shooter - which can happen if there is any obstacle in place of the intended tail of the unit.
                                    else if ( dir == ( frnd->isReflect() ? Battle::CellDirection::RIGHT : Battle::CellDirection::LEFT ) ) {
                                        const Battle::Position pos = Battle::Position::GetPosition( currentUnit, nearbyIdx );
                                        if ( pos.GetHead() == nullptr ) {
                                            continue;
                                        }

                                        assert( pos.isValidForUnit( currentUnit ) );
                                        assert( Battle::Board::GetDistance( pos, frnd->GetPosition() ) > 0 );

                                        if ( Battle::Board::GetDistance( pos, frnd->GetPosition() ) == 1 ) {
                                            continue;
                                        }
                                    }
                                }
                            }

                            if ( std::find( result.begin(), result.end(), nearbyIdx ) != result.end() ) {
                                continue;
                            }

                            result.push_back( nearbyIdx );
                        }
                    }

                    return result;
                }();

                for ( const int32_t idx : nearbyIndexes ) {
                    const Battle::Position pos = Battle::Position::GetPosition( currentUnit, idx );
                    if ( pos.GetHead() == nullptr ) {
                        continue;
                    }

                    assert( pos.isValidForUnit( currentUnit ) );
                    assert( Battle::Board::GetDistance( pos, frnd->GetPosition() ) > 0 );

                    if ( !arena.isPositionReachable( currentUnit, pos, false ) ) {
                        continue;
                    }

                    return { idx, arena.CalculateMoveDistance( currentUnit, pos ) };
                }

                return {};
            }();

            const std::vector<const Battle::Unit *> adjacentEnemies = [&enemies, frnd]() {
                std::vector<const Battle::Unit *> result;
                result.reserve( enemies.size() );

                for ( const Battle::Unit * enemy : enemies ) {
                    assert( enemy != nullptr );

                    const uint32_t dist = Battle::Board::GetDistance( frnd->GetPosition(), enemy->GetPosition() );
                    assert( dist > 0 );

                    if ( dist != 1 ) {
                        continue;
                    }

                    result.push_back( enemy );
                }

                return result;
            }();

            // If our archer is not blocked by enemy units, but the unit nevertheless cannot cover that archer, then ignore that archer
            if ( bestCoverCellInfo.idx == -1 && adjacentEnemies.empty() ) {
                continue;
            }

            // Either the unit can cover the friendly archer, or the archer is blocked by enemy units, which do not allow our unit to approach. As the distance to
            // estimate the archer's value, we take the smallest of the distance that must be overcome to cover the archer and the distance that must be overcome to
            // approach the nearest of the enemies blocking him.
            const auto [eitherFrndOrAdjEnemyIsReachable, dist] = [&arena, &currentUnit, &bestCoverCellInfo, &adjacentEnemies]() {
                std::pair<bool, uint32_t> result{ bestCoverCellInfo.idx != -1, bestCoverCellInfo.dist };

                for ( const Battle::Unit * enemy : adjacentEnemies ) {
                    assert( enemy != nullptr );

                    const CellDistanceInfo nearestToEnemyCellInfo = findNearestCellNextToUnit( arena, currentUnit, *enemy );
                    if ( nearestToEnemyCellInfo.idx == -1 ) {
                        continue;
                    }

                    if ( !result.first || nearestToEnemyCellInfo.dist < result.second ) {
                        result = { true, nearestToEnemyCellInfo.dist };
                    }
                }

                return result;
            }();

            // If the unit cannot cover the archer or approach any of the enemies blocking that archer, then ignore that archer
            if ( !eitherFrndOrAdjEnemyIsReachable ) {
                continue;
            }

            // If the unit cannot cover the archer or approach any of the enemies blocking that archer within two turns (according to a rough estimate), but there is
            // at least one enemy unit that can be immediately attacked by this unit, then ignore that archer. Very slow units (such as Hydra) should not waste time
            // covering archers far from them - especially if there are other enemy units nearby worthy of their attention.
            if ( isAnyEnemyCanBeAttackedImmediately && !currentUnit.isFlying() && dist > currentUnit.GetSpeed() * 2 ) {
                continue;
            }

            const double archerValue = frnd->GetStrength() - dist * defenseDistanceModifier;
            if ( archerValue < bestArcherValue ) {
                continue;
            }

            bestArcherValue = archerValue;

            target.cell = bestCoverCellInfo.idx;
            target.unit = nullptr;

            // If the archer is blocked by enemy units, it is necessary to attack them immediately, or at least take the best position to attack
            {
                MeleeAttackOutcome bestOutcome;

                for ( const Battle::Unit * enemy : adjacentEnemies ) {
                    assert( enemy != nullptr );

                    const MeleeAttackOutcome outcome = BestAttackOutcome( currentUnit, *enemy, valuesOfAttackPositions, allEnemiesThreat );

                    if ( IsOutcomeImproved( outcome, bestOutcome ) ) {
                        bestOutcome = outcome;

                        target.cell = outcome.fromIndex;
                        target.unit = outcome.canAttackImmediately ? enemy : nullptr;

                        DEBUG_LOG( DBG_BATTLE, DBG_TRACE,
                                   "- Set attack priority on " << enemy->GetName() << ", attack value: " << outcome.attackValue
                                                               << ", position value: " << outcome.positionValue )
                    }
                }
            }

            // If we have reached this point, then the unit should be able to either cover the archer or approach any of the enemies blocking that archer - although
            // perhaps without performing an immediate attack
            assert( Battle::Board::isValidIndex( target.cell ) );

            // The unit is going to attack one of the enemy units that blocked the archer, nothing else needs to be done
            if ( target.unit != nullptr ) {
                continue;
            }

            // It makes sense for a unit that ignores retaliation to attack neighboring enemy units, even if it is covering an archer, since in this case it will not
            // receive unnecessary retaliatory damage (which could affect the duration of the cover). Also, archers with the ability to shoot at area may not always
            // attack enemy units in close proximity to friendly units due to fear of friendly fire, so covering friendly units should help by attacking enemy units
            // next to them.
            if ( !currentUnit.isIgnoringRetaliation() && !frnd->isAbilityPresent( fheroes2::MonsterAbilityType::AREA_SHOT ) ) {
                continue;
            }

            // If the decision is made to attack one of the neighboring enemy units (if any) while covering the archer, then we should choose the best target
            {
                double bestAttackValue = 0.0;

                for ( const Battle::Unit * enemy : enemies ) {
                    assert( enemy != nullptr );

                    if ( !Battle::Board::CanAttackTargetFromPosition( currentUnit, *enemy, target.cell ) ) {
                        continue;
                    }

                    const Battle::Position pos = Battle::Position::GetReachable( currentUnit, target.cell );
                    assert( pos.isValidForUnit( currentUnit ) );

                    const double attackValue = optimalAttackValue( currentUnit, *enemy, pos, allEnemiesThreat );
                    if ( bestAttackValue < attackValue ) {
                        bestAttackValue = attackValue;

                        target.unit = enemy;

                        DEBUG_LOG( DBG_BATTLE, DBG_TRACE, "- Set attack priority on " << enemy->GetName() << ", attack value: " << attackValue )
                    }
                }
            }
        }
    }

    if ( target.cell != -1 ) {
        if ( target.unit ) {
            DEBUG_LOG( DBG_BATTLE, DBG_INFO, currentUnit.GetName() << " attacking " << target.unit->GetName() << " from cell " << target.cell )
        }
        else {
            DEBUG_LOG( DBG_BATTLE, DBG_INFO, currentUnit.GetName() << " covering friendly archers, moving to cell " << target.cell )
        }

        return target;
    }

    // 2. Otherwise, try to find a suitable target that can be attacked from our half of the battlefield
    {
        MeleeAttackOutcome bestOutcome;

        for ( const Battle::Unit * enemy : enemies ) {
            assert( enemy != nullptr );

            const MeleeAttackOutcome outcome
                = BestAttackOutcome( currentUnit, *enemy, valuesOfAttackPositions, allEnemiesThreat,
                                     [this, &currentUnit]( const Battle::Position & pos ) { return isPositionLocatedInDefendedArea( currentUnit, pos ); } );

            if ( !Battle::Board::isValidIndex( outcome.fromIndex ) ) {
                continue;
            }

            if ( IsOutcomeImproved( outcome, bestOutcome ) ) {
                bestOutcome = outcome;

                target.cell = outcome.fromIndex;
                target.unit = outcome.canAttackImmediately ? enemy : nullptr;

                DEBUG_LOG( DBG_BATTLE, DBG_TRACE,
                           "- Set attack priority on " << enemy->GetName() << ", attack value: " << outcome.attackValue << ", position value: " << outcome.positionValue )
            }
        }

        if ( target.unit ) {
            DEBUG_LOG( DBG_BATTLE, DBG_INFO, currentUnit.GetName() << " attacking " << target.unit->GetName() << " from cell " << target.cell )
        }
    }

    return target;
}

bool AI::BattlePlanner::isPositionLocatedInDefendedArea( const Battle::Unit & currentUnit, const Battle::Position & pos ) const
{
    assert( pos.isReflect() == currentUnit.GetPosition().isReflect() && pos.GetHead() != nullptr );

    // Units whose affiliation has been changed are still looking in the direction they originally looked
    const bool reflect = ( currentUnit.GetArmyColor() == _myColor ? currentUnit.isReflect() : !currentUnit.isReflect() );

    const auto checkIdx = [this, reflect]( const int32_t idx ) {
        if ( _defendingCastle ) {
            return Battle::Board::isCastleIndex( idx );
        }

        return ( Battle::Board::GetDistanceFromBoardEdgeAlongXAxis( idx, reflect ) <= Battle::Board::widthInCells / 2 );
    };

    if ( !checkIdx( pos.GetHead()->GetIndex() ) ) {
        return false;
    }

    if ( pos.GetTail() && !checkIdx( pos.GetTail()->GetIndex() ) ) {
        return false;
    }

    return true;
}
