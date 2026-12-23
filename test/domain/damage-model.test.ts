import { describe, it, expect } from 'vitest'
import type { Step } from '../../src/domain/types'
import { resolveAttackWithOverflow } from '../../src/domain/game'

/**
 * Tests for `resolveAttackWithOverflow`.
 *
 * This function models damage per miniature with overflow using a global
 * probability distribution: dist[d] = P(unit has lost exactly d wounds).
 *
 * For each unsaved attack and each state d with probability > 0:
 *   - remaining = W - (d % W)          // wounds on the current target model
 *   - k ~ Binomial(D, pFailFNP)        // wounds that pass FNP
 *   - new d = d + min(k, remaining)    // overflow beyond the model is lost
 *   - if d == W × models, the state is capped (all models dead)
 *
 * Focus fire emerges naturally from the (d % W) indexing: attacks always
 * target the model that is closest to dying first.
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
    it('rolls FNP point-by-point with overflow (damage > wounds)', () => {
        // 1 attack, damage 3, model with 2 wounds, FNP 5+
        //
        // Each damage point is resolved sequentially. For each point:
        //   - If model alive: roll FNP. Fail → lose 1 wound. Save → no loss.
        //   - If model dead: overflow, point wasted.
        //
        // Point 1: W2, roll FNP. P(fail) = 2/3.
        // Point 2: if alive (1/3), roll FNP again. If dead (2/3), overflow.
        //
        // Distribution: {0: 1/27, 1: 6/27, 2: 20/27}
        // E[lost] = 0×1/27 + 1×6/27 + 2×20/27 = 46/27
        const result = resolveAttackWithOverflow(1, autoWound, 3, fnp5plus, 2, 1)
        expect(result.woundsLost).toBeCloseTo(46 / 27)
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
        // Each of 4 damage points resolved sequentially.
        // P(fail FNP 4+) = 1/2 per point.
        // k ~ Bin(4, 1/2): P(0)=1/16, P(1)=4/16, P(2)=6/16, P(3)=4/16, P(4)=1/16
        // d'=min(k, 2): {0:1/16, 1:4/16, 2:11/16}
        // E[lost] = 0 + 4/16 + 22/16 = 26/16 = 13/8
        const result = resolveAttackWithOverflow(1, autoWound, 4, fnp4plus, 2, 1)
        expect(result.woundsLost).toBeCloseTo(13 / 8)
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
        // Distribution model: dist[d] = P(unit lost d total wounds)
        //
        // Attack 1: d=0, remaining=2. k~Bin(3, 2/3).
        //   dist = {0: 1/27, 1: 6/27, 2: 20/27}
        //
        // Attack 2: each state resolved independently.
        //   d=0 (1/27): remaining=2 → spreads to {0,1,2}
        //   d=1 (6/27): remaining=1 → spreads to {1,2}
        //   d=2 (20/27): remaining=2 (model B) → spreads to {2,3,4}
        //
        // E[lost] = 788/243 ≈ 3.243
        const result = resolveAttackWithOverflow(2, autoWound, 3, fnp5plus, 2, 2)
        expect(result.woundsLost).toBeCloseTo(788 / 243)
    })

    it('massive damage with focus fire: FNP absorbs repeated hits on same model', () => {
        // 4 attacks, damage 5, 2 models with 2 wounds each, FNP 5+
        // With D5 and capacity 4, nearly all damage gets through FNP.
        // E[lost] ≈ 4 (almost all wounds lost, ~0.00004 short)
        const result = resolveAttackWithOverflow(4, autoWound, 5, fnp5plus, 2, 2)
        expect(result.woundsLost).toBeCloseTo(4)
    })

    it('D1 with FNP on many models: each attack is independent', () => {
        // 4 attacks, damage 1, 4 models with 1 wound each, FNP 5+
        // With D1 there is no overflow. Each attack independently has
        // P(fail FNP) = 2/3 chance of killing one wound.
        // E[lost] = 4 × (2/3) = 8/3
        const result = resolveAttackWithOverflow(4, autoWound, 1, fnp5plus, 1, 4)
        expect(result.woundsLost).toBeCloseTo(8 / 3)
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
        // 3 attacks, damage 2, 5 models with 3 wounds each, FNP 5+
        // Distribution model resolves each attack point-by-point.
        // E[lost] = 892/243 ≈ 3.671
        const result = resolveAttackWithOverflow(3, autoWound, 2, fnp5plus, 3, 5)
        expect(result.woundsLost).toBeCloseTo(892 / 243)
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
        // Expected unsaves: 12 x (1/2) x (1/2) x (2/3) = 2
        // Same as 2 auto-wound attacks: D3, W2, 2 models, FNP 5+
        // E[lost] = 788/243 ≈ 3.243
        const steps: Step[] = [
            { threshold: 4, countsAs: 'success' },
            { threshold: 4, countsAs: 'success' },
            { threshold: 5, countsAs: 'failure' },
        ]
        const result = resolveAttackWithOverflow(12, steps, 3, fnp5plus, 2, 2)
        expect(result.woundsLost).toBeCloseTo(788 / 243)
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
        // 100 damage points resolved sequentially. Each point rolls FNP.
        // P(model survives all 100) = (1/3)^100 ≈ 0
        // E[lost] ≈ 1 (model almost certainly dies)
        const result = resolveAttackWithOverflow(1, autoWound, 100, fnp5plus, 1, 1)
        expect(result.woundsLost).toBeCloseTo(1)
    })
})

// ---------------------------------------------------------------------------
// Tests: User-specified validation cases
// ---------------------------------------------------------------------------

describe('resolveAttackWithOverflow - user validation cases', () => {
    it('1 attack, D2, W1, 1 model, FNP 4+ → 0.75', () => {
        // Point-by-point: point 1 rolls FNP (50% fail).
        // If fail → model dies, point 2 overflows.
        // If save → point 2 rolls FNP (50% fail).
        // E[lost] = 1/2 + 1/2×1/2 = 3/4
        const result = resolveAttackWithOverflow(1, autoWound, 2, fnp4plus, 1, 1)
        expect(result.woundsLost).toBeCloseTo(0.75)
    })

    it('2 attacks, D1, W3, 3 models, FNP 6+ → 5/3', () => {
        // D1, no overflow possible per attack. Each attack independently
        // has P(fail FNP 6+) = 5/6 chance of losing 1 wound.
        // E[lost] = 2 × 5/6 = 5/3
        const fnp6plus: Step[] = [{ threshold: 6, countsAs: 'failure' }]
        const result = resolveAttackWithOverflow(2, autoWound, 1, fnp6plus, 3, 3)
        expect(result.woundsLost).toBeCloseTo(5 / 3)
    })

    it('4 attacks, D2, W3, 3 models, FNP 4+ → 3.766', () => {
        // Distribution model resolves each attack point-by-point.
        const result = resolveAttackWithOverflow(4, autoWound, 2, fnp4plus, 3, 3)
        expect(result.woundsLost).toBeCloseTo(3.766, 2)
    })
})
