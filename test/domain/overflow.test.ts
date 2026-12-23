import { describe, it, expect } from 'vitest'
import { resolveAttack } from '../../src/domain/game'
import type { Step } from '../../src/domain/types'

/**
 * These tests demonstrate that the current `resolveAttack` function does NOT
 * account for overflow (excess damage beyond a model's wounds is wasted) and
 * applies FNP per damage point instead of per wound.
 *
 * Current behavior:
 *   damagePoints = wounds x damage
 *   afterFNP = damagePoints x P(fail FNP)
 *
 * Correct behavior (Option B):
 *   - Damage per attack is capped at the model's wounds (overflow is lost)
 *   - FNP is rolled once per wound at risk, not per damage point
 *
 * All tests in this file FAIL because the current implementation gives
 * incorrect results for scenarios where damage > woundsPerModel.
 */

// Helper: pre-damage steps that guarantee every attack wounds (100% hit, wound, save-fail)
const autoWound: Step[] = [
    { threshold: 1, countsAs: 'success' }, // hit: always succeeds
    { threshold: 1, countsAs: 'success' }, // wound: always succeeds
    { threshold: 7, countsAs: 'failure' }, // save: always fails (7+ save never succeeds)
]

const noFNP: Step[] = [
    { threshold: 7, countsAs: 'failure' }, // FNP 7+: never saves
]

const fnp5plus: Step[] = [
    { threshold: 5, countsAs: 'failure' }, // FNP 5+: P(fail) = 2/3
]

describe('BUG: current resolveAttack ignores overflow', () => {
    it('overestimates damage when damage > wounds per model (no FNP)', () => {
        // 10 attacks, damage 3, models with 2 wounds each, 10 models, no FNP
        //
        // CORRECT: Each attack deals min(3, 2) = 2 wounds. 10 x 2 = 20 total wounds lost.
        // CURRENT: damagePoints = 10 x 3 = 30 (ignores overflow)
        //
        // The current code treats damage as fully additive, ignoring that each model
        // can only absorb 2 wounds before dying.
        const result = resolveAttack(10, autoWound, 3, noFNP)

        // The correct answer (with overflow) should be 20, but the current code gives 30
        expect(result).toBeCloseTo(20) // FAILS: current returns 30
    })

    it('overestimates FNP damage when damage > wounds per model', () => {
        // 10 attacks, damage 3, models with 2 wounds each, 10 models, FNP 5+
        //
        // CORRECT:
        //   - Each attack: model has 2 wounds, FNP rolled 2 times (per wound, not per damage)
        //   - Expected wounds lost per attack: 2 x P(fail FNP) = 2 x (2/3) = 4/3
        //   - Total: 10 x 4/3 = 40/3 = 13.333...
        //
        // CURRENT:
        //   - damagePoints = 10 x 3 = 30
        //   - afterFNP = 30 x (2/3) = 20
        //
        // The current code rolls FNP against all 30 damage points instead of
        // against only the 20 wounds that models can actually lose.
        const result = resolveAttack(10, autoWound, 3, fnp5plus)

        // The correct answer should be 40/3, but the current code gives 20
        expect(result).toBeCloseTo(40 / 3) // FAILS: current returns 20
    })

    it('overestimates single-attack damage when damage > wounds', () => {
        // 1 attack, damage 3, 1 model with 2 wounds, no FNP
        //
        // CORRECT: Model loses min(3, 2) = 2 wounds. 1 damage point is wasted (overflow).
        // CURRENT: Returns 1 x 3 = 3 (no overflow cap)
        const result = resolveAttack(1, autoWound, 3, noFNP)

        expect(result).toBeCloseTo(2) // FAILS: current returns 3
    })

    it('is correct when damage equals wounds per model (no overflow)', () => {
        // 10 attacks, damage 2, models with 2 wounds each, 10 models, FNP 5+
        //
        // When damage == woundsPerModel, there is no overflow, so the current
        // code gives the correct answer.
        //
        // Per attack: 2 wounds at risk, FNP rolled 2 times.
        // Expected wounds lost: 2 x (2/3) = 4/3 per attack
        // Total: 10 x 4/3 = 40/3
        //
        // Current code: 10 x 2 x (2/3) = 40/3 (same answer!)
        const result = resolveAttack(10, autoWound, 2, fnp5plus)

        expect(result).toBeCloseTo(40 / 3) // PASSES: no overflow when damage = wounds
    })

    it('is correct when damage is less than wounds per model', () => {
        // 10 attacks, damage 1, models with 3 wounds, 10 models, FNP 5+
        //
        // When damage < woundsPerModel, no overflow occurs.
        // Current code: 10 x 1 x (2/3) = 20/3
        // Correct: 10 x 1 x (2/3) = 20/3 (same)
        const result = resolveAttack(10, autoWound, 1, fnp5plus)

        expect(result).toBeCloseTo(20 / 3) // PASSES: no overflow when damage < wounds
    })

    it('dramatically overestimates when many attacks hit a single small model', () => {
        // 10 attacks, damage 3, 1 model with 2 wounds, no FNP
        //
        // CORRECT: The model has only 2 wounds total. It dies after the first attack.
        // Remaining 9 attacks have no target. Total wounds lost: 2.
        //
        // CURRENT: 10 x 3 = 30 (completely ignores that the model only has 2 wounds!)
        const result = resolveAttack(10, autoWound, 3, noFNP)

        // The correct answer should be 2 (model has only 2 total wounds)
        // Current code returns 30
        expect(result).toBeCloseTo(2) // FAILS: current returns 30
    })
})
