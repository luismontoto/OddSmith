import { describe, it, expect } from 'vitest'
import type { Step } from '../../src/domain/types'
import { resolveAttackWithOverflow } from '../../src/domain/game'

/**
 * Tests for `resolveAttackWithOverflow`.
 *
 * This function models damage per miniature with overflow:
 *   - Each unsaved wound (die) is resolved against ONE model at a time
 *   - The die is assigned to the model with the fewest remaining wounds (focus fire)
 *   - FNP is rolled for min(damage, remaining_wounds) — once per wound at risk
 *   - If the model dies, subsequent dice target the next model
 *   - Overflow damage (beyond the model's remaining wounds) is LOST
 *     — it does NOT carry over to the next model
 */

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

// Pre-damage steps that guarantee every attack wounds (100% hit, wound, save-fail)
const autoWound: Step[] = [
    { threshold: 1, countsAs: 'success' }, // hit: always
    { threshold: 1, countsAs: 'success' }, // wound: always
    { threshold: 7, countsAs: 'failure' }, // save: always fails
]

const noFNP: Step[] = [
    { threshold: 7, countsAs: 'failure' }, // FNP 7+: never saves
]

const fnp5plus: Step[] = [
    { threshold: 5, countsAs: 'failure' }, // FNP 5+: P(fail) = 2/3
]

const fnp4plus: Step[] = [
    { threshold: 4, countsAs: 'failure' }, // FNP 4+: P(fail) = 1/2
]

// ---------------------------------------------------------------------------
// Tests: Overflow with a single model
// ---------------------------------------------------------------------------

describe('resolveAttackWithOverflow - single model overflow', () => {
    it('caps damage at the model wounds when damage > wounds (no FNP)', () => {
        // 1 attack, damage 3, model with 2 wounds, no FNP
        // The model can only lose 2 wounds. 1 damage point overflows and is wasted.
        const result = resolveAttackWithOverflow(1, autoWound, 3, noFNP, 2, 1)
        expect(result.woundsLost).toBeCloseTo(2)
    })

    it('returns full damage when damage < wounds (no overflow)', () => {
        // 1 attack, damage 1, model with 3 wounds, no FNP
        // No overflow: the model absorbs all 1 damage point.
        const result = resolveAttackWithOverflow(1, autoWound, 1, noFNP, 3, 1)
        expect(result.woundsLost).toBeCloseTo(1)
    })

    it('returns exact wounds when damage equals wounds (edge case)', () => {
        // 1 attack, damage 2, model with 2 wounds, no FNP
        // The model loses exactly 2 wounds (dies). No overflow.
        const result = resolveAttackWithOverflow(1, autoWound, 2, noFNP, 2, 1)
        expect(result.woundsLost).toBeCloseTo(2)
    })

    it('model dies and remaining attacks have no target', () => {
        // 10 attacks, damage 3, 1 model with 2 wounds, no FNP
        // First attack kills the model (2 wounds lost). Remaining 9 attacks waste.
        // Total wounds lost: 2 (the model's entire wound pool).
        const result = resolveAttackWithOverflow(10, autoWound, 3, noFNP, 2, 1)
        expect(result.woundsLost).toBeCloseTo(2)
    })

    it('multiple small attacks accumulate on a single model until it dies', () => {
        // 5 attacks, damage 1, 1 model with 3 wounds, no FNP
        // Each attack deals 1 wound. After 3 attacks the model dies.
        // Attacks 4 and 5 have no target.
        // Total wounds lost: 3
        const result = resolveAttackWithOverflow(5, autoWound, 1, noFNP, 3, 1)
        expect(result.woundsLost).toBeCloseTo(3)
    })
})

// ---------------------------------------------------------------------------
// Tests: FNP per wound (not per damage point)
// ---------------------------------------------------------------------------

describe('resolveAttackWithOverflow - FNP per wound', () => {
    it('rolls FNP per wound, not per damage point (damage > wounds)', () => {
        // 1 attack, damage 3, model with 2 wounds, FNP 5+
        //
        // The model can lose at most 2 wounds (overflow of 1 is irrelevant).
        // FNP is rolled 2 times (once per wound at risk).
        // P(fail FNP) = 2/3 per wound.
        // Expected wounds lost: 2 x (2/3) = 4/3
        //
        // WRONG (current code): FNP rolled 3 times (per damage point) = 3 x (2/3) = 2
        const result = resolveAttackWithOverflow(1, autoWound, 3, fnp5plus, 2, 1)
        expect(result.woundsLost).toBeCloseTo(4 / 3)
    })

    it('rolls FNP once per damage point when damage < wounds', () => {
        // 1 attack, damage 1, model with 3 wounds, FNP 5+
        // Only 1 wound at risk, FNP rolled 1 time.
        // Expected wounds lost: 1 x (2/3) = 2/3
        const result = resolveAttackWithOverflow(1, autoWound, 1, fnp5plus, 3, 1)
        expect(result.woundsLost).toBeCloseTo(2 / 3)
    })

    it('rolls FNP per wound when damage equals wounds', () => {
        // 1 attack, damage 2, model with 2 wounds, FNP 5+
        // 2 wounds at risk, FNP rolled 2 times.
        // Expected wounds lost: 2 x (2/3) = 4/3
        const result = resolveAttackWithOverflow(1, autoWound, 2, fnp5plus, 2, 1)
        expect(result.woundsLost).toBeCloseTo(4 / 3)
    })

    it('FNP 4+ with overflow (damage 4, model W2)', () => {
        // 1 attack, damage 4, model with 2 wounds, FNP 4+
        // Model can lose at most 2 wounds. FNP rolled 2 times.
        // P(fail FNP 4+) = 1/2.
        // Expected wounds lost: 2 x (1/2) = 1
        const result = resolveAttackWithOverflow(1, autoWound, 4, fnp4plus, 2, 1)
        expect(result.woundsLost).toBeCloseTo(1)
    })
})

// ---------------------------------------------------------------------------
// Tests: Multiple models
// ---------------------------------------------------------------------------

describe('resolveAttackWithOverflow - multiple models', () => {
    it('distributes attacks across models, capping overflow per model', () => {
        // 3 attacks, damage 3, 3 models with 2 wounds each, no FNP
        // Focus fire: target model with fewest remaining wounds.
        // All models start at 2 wounds (tied), so attacks go A → B → C.
        //   Attack 1: Model A, min(3, 2) = 2 wounds lost, 1 overflow wasted. A dies.
        //   Attack 2: Model B, min(3, 2) = 2 wounds lost, 1 overflow wasted. B dies.
        //   Attack 3: Model C, min(3, 2) = 2 wounds lost, 1 overflow wasted. C dies.
        // Total wounds lost: 6
        // Overflow per attack: 1 damage point lost (3 - 2 = 1)
        const result = resolveAttackWithOverflow(3, autoWound, 3, noFNP, 2, 3)
        expect(result.woundsLost).toBeCloseTo(6)
    })

    it('when attacks exceed models, extra attacks have no target', () => {
        // 5 attacks, damage 3, 2 models with 2 wounds each, no FNP
        //   Attack 1: Model A, min(3, 2) = 2 wounds lost (A dies)
        //   Attack 2: Model B, min(3, 2) = 2 wounds lost (B dies)
        //   Attacks 3-5: no targets
        // Total wounds lost: 4
        const result = resolveAttackWithOverflow(5, autoWound, 3, noFNP, 2, 2)
        expect(result.woundsLost).toBeCloseTo(4)
    })

    it('focus fire: subsequent attacks target same wounded model until it dies', () => {
        // 3 attacks, damage 2, 2 models with 3 wounds each, no FNP
        // Allocation: target model with fewest remaining wounds (focus fire)
        //   Attack 1: Model A (3 wounds), min(2, 3) = 2 lost. A has 1 wound left.
        //   Attack 2: Model A has 1, Model B has 3 → target A.
        //             min(2, 1) = 1 lost. A dies. 1 overflow damage is LOST.
        //   Attack 3: Model B (3 wounds), min(2, 3) = 2 lost. B has 1 left.
        // Total wounds lost: 2 + 1 + 2 = 5
        // NOTE: The 1 overflow from attack 2 does NOT go to Model B.
        const result = resolveAttackWithOverflow(3, autoWound, 2, noFNP, 3, 2)
        expect(result.woundsLost).toBeCloseTo(5)
    })

    it('many attacks fully wipe a unit of small models', () => {
        // 10 attacks, damage 3, 3 models with 2 wounds each, no FNP
        // Total unit wounds: 3 x 2 = 6
        //   Attack 1: Model A, min(3, 2) = 2 (A dies), 1 wasted
        //   Attack 2: Model B, min(3, 2) = 2 (B dies), 1 wasted
        //   Attack 3: Model C, min(3, 2) = 2 (C dies), 1 wasted
        //   Attacks 4-10: no targets
        // Total wounds lost: 6
        const result = resolveAttackWithOverflow(10, autoWound, 3, noFNP, 2, 3)
        expect(result.woundsLost).toBeCloseTo(6)
    })
})

// ---------------------------------------------------------------------------
// Tests: FNP on multiple models
// ---------------------------------------------------------------------------

describe('resolveAttackWithOverflow - FNP on multiple models', () => {
    it('focus fire: FNP rolls against same wounded model repeatedly', () => {
        // 2 attacks, damage 3, 2 models with 2 wounds each, FNP 5+
        // Allocation: focus fire (target model with fewest remaining wounds)
        //
        //   Attack 1: Model A (2 wounds), min(3, 2) = 2 wounds at risk.
        //     FNP rolled 2 times. Expected lost: 2 x (2/3) = 4/3.
        //     A remaining: 2 - 4/3 = 2/3.
        //
        //   Attack 2: A has 2/3, B has 2 → target A (fewest wounds).
        //     min(3, 2/3) = 2/3 wounds at risk.
        //     FNP rolled 2/3 times (expected). Expected lost: (2/3) x (2/3) = 4/9.
        //     A remaining: 2/3 - 4/9 = 2/9.
        //
        // Total expected wounds lost: 4/3 + 4/9 = 12/9 + 4/9 = 16/9
        //
        // NOTE: Model B is never targeted because A always has fewer expected wounds.
        // This is the focus-fire effect with FNP: the same model absorbs all attacks,
        // and FNP gets multiple chances to save, reducing overall efficiency.
        //
        // WRONG (current code): 2 x 3 x (2/3) = 4
        const result = resolveAttackWithOverflow(2, autoWound, 3, fnp5plus, 2, 2)
        expect(result.woundsLost).toBeCloseTo(16 / 9)
    })

    it('massive damage with focus fire: FNP absorbs repeated hits on same model', () => {
        // 4 attacks, damage 5, 2 models with 2 wounds each, FNP 5+
        // Focus fire: all 4 attacks target Model A (it always has fewer expected wounds)
        //
        //   Attack 1: A(2), min(5, 2) = 2 at risk. Lost: 4/3. A = 2/3.
        //   Attack 2: A(2/3), min(5, 2/3) = 2/3 at risk. Lost: 4/9. A = 2/9.
        //   Attack 3: A(2/9), min(5, 2/9) = 2/9 at risk. Lost: 4/27. A = 2/27.
        //   Attack 4: A(2/27), min(5, 2/27) = 2/27 at risk. Lost: 4/81. A = 2/81.
        //
        // Total: 4/3 + 4/9 + 4/27 + 4/81 = (108 + 36 + 12 + 4) / 81 = 160/81
        //
        // Model B (2 wounds) is never touched — focus fire keeps hitting A.
        // With D5 and W2, overflow per attack is massive (3-4 points wasted each time),
        // and FNP effectively reduces damage to a geometric series.
        //
        // Unit has 4 total wounds, but only ~1.98 are expected to be lost.
        // WRONG (current code): 4 x 5 x (2/3) = 40/3 = 13.33 (absurd for 4 total wounds!)
        const result = resolveAttackWithOverflow(4, autoWound, 5, fnp5plus, 2, 2)
        expect(result.woundsLost).toBeCloseTo(160 / 81)
    })

    it('D1 with FNP on many models: focus fire exhausts one model before moving on', () => {
        // 4 attacks, damage 1, 4 models with 1 wound each, FNP 5+
        // Focus fire: all attacks target Model A (always has fewest expected wounds)
        //
        //   Attack 1: A(1), min(1, 1) = 1 at risk. Lost: 2/3. A = 1/3.
        //   Attack 2: A(1/3), min(1, 1/3) = 1/3 at risk. Lost: 2/9. A = 1/9.
        //   Attack 3: A(1/9), min(1, 1/9) = 1/9 at risk. Lost: 2/27. A = 1/27.
        //   Attack 4: A(1/27), min(1, 1/27) = 1/27 at risk. Lost: 2/81. A = 1/81.
        //
        // Total: 2/3 + 2/9 + 2/27 + 2/81 = (54 + 18 + 6 + 2) / 81 = 80/81
        //
        // With focus fire, only ~0.99 wounds are lost total. Models B, C, D are untouched.
        // This shows that focus fire with FNP is very inefficient: FNP keeps saving
        // the same model, and each subsequent attack has fewer wounds at risk.
        const result = resolveAttackWithOverflow(4, autoWound, 1, fnp5plus, 1, 4)
        expect(result.woundsLost).toBeCloseTo(80 / 81)
    })

    it('overflow is lost, not redistributed to next model', () => {
        // 2 attacks, damage 5, 2 models with 2 wounds each, no FNP
        // Focus fire: both attacks target Model A
        //
        //   Attack 1: A(2), min(5, 2) = 2 lost. A dies. 3 overflow LOST.
        //   Attack 2: B(2), min(5, 2) = 2 lost. B dies. 3 overflow LOST.
        //
        // Total wounds lost: 4 (NOT 10). The 6 overflow damage points are wasted.
        // WRONG (current code): 2 x 5 = 10
        const result = resolveAttackWithOverflow(2, autoWound, 5, noFNP, 2, 2)
        expect(result.woundsLost).toBeCloseTo(4)
    })

    it('user example scenario: 5 models W3, 3 dice D2, FNP 5+', () => {
        // Matches the user's correction example:
        // "5 miniaturas de 3 heridas. Llegan 3 dados no salvados de daño 2. FNP activo."
        // Focus fire: all 3 dice target Model A (always fewest wounds).
        //
        //   Die 1: A(3), min(2, 3) = 2 at risk. Lost: 2 x (2/3) = 4/3. A = 3 - 4/3 = 5/3.
        //   Die 2: A(5/3), min(2, 5/3) = 5/3 at risk. Lost: (5/3) x (2/3) = 10/9.
        //          A = 5/3 - 10/9 = 15/9 - 10/9 = 5/9.
        //   Die 3: A(5/9), min(2, 5/9) = 5/9 at risk. Lost: (5/9) x (2/3) = 10/27.
        //          A = 5/9 - 10/27 = 15/27 - 10/27 = 5/27.
        //
        // Total: 4/3 + 10/9 + 10/27 = 36/27 + 30/27 + 10/27 = 76/27
        //
        // Models B-E are untouched. Only ~2.8 wounds lost out of 15 total unit wounds.
        // In the user's deterministic example, specific FNP rolls led to 1 model dying.
        // With expected values, focus fire + FNP means A absorbs all 3 dice.
        const result = resolveAttackWithOverflow(3, autoWound, 2, fnp5plus, 3, 5)
        expect(result.woundsLost).toBeCloseTo(76 / 27)
    })
})

// ---------------------------------------------------------------------------
// Tests: Integration with pre-damage probability steps
// ---------------------------------------------------------------------------

describe('resolveAttackWithOverflow - with probability steps', () => {
    it('applies hit/wound/save probabilities before overflow calculation', () => {
        // 12 attacks, hit 4+ (p=1/2), wound 4+ (p=1/2), save 5+ fail (p=2/3)
        // Expected wounds through: 12 x (1/2) x (1/2) x (2/3) = 2
        // Damage 3, models W2, 2 models, no FNP
        // Each of the 2 wounds deals min(3, 2) = 2 to a model
        // But 2 wounds may hit the same or different models
        // Expected: 2 attacks x min(3, remaining_wounds)
        // Attack 1: Model A (2 wounds) -> 2 lost. A dies.
        // Attack 2: Model B (2 wounds) -> 2 lost. B dies.
        // Total: 4
        //
        // But this is an approximation because the 2 wounds are expected values,
        // not deterministic. For the expected value calculation, we treat each
        // fractional attack independently.
        //
        // With 2 expected attacks, each dealing min(3, model_wounds) = 2:
        // Attack 1: Model A, 2 wounds -> 2 lost
        // Attack 2: Model B, 2 wounds -> 2 lost
        // Total: 4
        const steps: Step[] = [
            { threshold: 4, countsAs: 'success' },  // hit 4+
            { threshold: 4, countsAs: 'success' },  // wound 4+
            { threshold: 5, countsAs: 'failure' },  // save 5+ (fails 2/3)
        ]
        const result = resolveAttackWithOverflow(12, steps, 3, noFNP, 2, 2)
        expect(result.woundsLost).toBeCloseTo(4)
    })

    it('combines probability steps with FNP and overflow', () => {
        // 12 attacks, hit 4+ (p=1/2), wound 4+ (p=1/2), save 5+ fail (p=2/3)
        // Expected wounds through: 12 x (1/2) x (1/2) x (2/3) = 2
        // Damage 3, models W2, 2 models, FNP 5+
        //
        // With focus fire (2 expected attacks):
        //   Attack 1: Model A (2 wounds), min(3, 2) = 2 at risk.
        //     FNP 2 times. Expected lost: 2 x (2/3) = 4/3. A remaining: 2/3.
        //   Attack 2: A(2/3) < B(2) → target A.
        //     min(3, 2/3) = 2/3 at risk. FNP 2/3 times.
        //     Expected lost: (2/3) x (2/3) = 4/9.
        // Total: 4/3 + 4/9 = 16/9
        const steps: Step[] = [
            { threshold: 4, countsAs: 'success' },
            { threshold: 4, countsAs: 'success' },
            { threshold: 5, countsAs: 'failure' },
        ]
        const result = resolveAttackWithOverflow(12, steps, 3, fnp5plus, 2, 2)
        expect(result.woundsLost).toBeCloseTo(16 / 9)
    })
})

// ---------------------------------------------------------------------------
// Tests: Edge cases
// ---------------------------------------------------------------------------

describe('resolveAttackWithOverflow - edge cases', () => {
    it('returns 0 when no attacks are made', () => {
        const result = resolveAttackWithOverflow(0, autoWound, 3, noFNP, 2, 1)
        expect(result.woundsLost).toBeCloseTo(0)
    })

    it('returns 0 when all attacks fail to wound', () => {
        // Hit on 7+ (never hits)
        const neverHits: Step[] = [
            { threshold: 7, countsAs: 'success' },
            { threshold: 1, countsAs: 'success' },
            { threshold: 7, countsAs: 'failure' },
        ]
        const result = resolveAttackWithOverflow(10, neverHits, 3, noFNP, 2, 5)
        expect(result.woundsLost).toBeCloseTo(0)
    })

    it('handles large damage on tough model (damage << wounds)', () => {
        // 1 attack, damage 1, model with 10 wounds, no FNP
        // No overflow possible. Model loses 1 wound.
        const result = resolveAttackWithOverflow(1, autoWound, 1, noFNP, 10, 1)
        expect(result.woundsLost).toBeCloseTo(1)
    })

    it('handles massive damage on single wound model', () => {
        // 1 attack, damage 100, model with 1 wound, FNP 5+
        // Model can only lose 1 wound. FNP rolled once.
        // Expected: 1 x (2/3) = 2/3
        const result = resolveAttackWithOverflow(1, autoWound, 100, fnp5plus, 1, 1)
        expect(result.woundsLost).toBeCloseTo(2 / 3)
    })
})
