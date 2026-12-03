import { describe, it, expect } from 'vitest'
import { resolveSequence, resolveAttack, stepProbability } from './game'

describe('resolveSequence', () => {
    it('applies a single success step to the initial count', () => {
        const result = resolveSequence(10, [
            { threshold: 4, countsAs: 'success' }
        ])
        expect(result).toBeCloseTo(5)
    })

    it('applies a failure-counted step (e.g. a save)', () => {
        const result = resolveSequence(12, [
            { threshold: 5, countsAs: 'failure' }
        ])
        expect(result).toBeCloseTo(8)
    })

    it('applies multiple success steps (hit then wound)', () => {
        const result = resolveSequence(20, [
            { threshold: 3, countsAs: 'success' },
            { threshold: 4, countsAs: 'success' }
        ])
        expect(result).toBeCloseTo(6.6666)
    })
    it('adds an extra die for each natural 6 on a success step', () => {
        const result = resolveSequence(10, [
            { threshold: 4, countsAs: 'success', extraOnSix: 1 }
        ])
        expect(result).toBeCloseTo(20 / 3)
    })
    it('adds no extra die when a 6 is not a success (threshold 7)', () => {
        const result = resolveSequence(10, [
            { threshold: 7, countsAs: 'success', extraOnSix: 1 }
        ])
        expect(result).toBeCloseTo(0)
    })
    it('ignores extraOnSix on a failure step', () => {
        const result = resolveSequence(12, [
            { threshold: 5, countsAs: 'failure', extraOnSix: 1 }
        ])
        expect(result).toBeCloseTo(8)
    })
})

describe('resolveAttack', () => {
    it('resolves a full attack with damage and no FNP', () => {
        const result = resolveAttack(
            10,
            [
                { threshold: 3, countsAs: 'success' }, // hit
                { threshold: 4, countsAs: 'success' }, // wound
                { threshold: 5, countsAs: 'failure' }, // save
            ],
            2, // damage
            [
                { threshold: 7, countsAs: 'failure' }, // no FNP
            ]
        )
        expect(result).toBeCloseTo(40 / 9)
    })
    it('resolves a full attack with an active FNP', () => {
        const result = resolveAttack(
            10,
            [
                { threshold: 3, countsAs: 'success' },
                { threshold: 4, countsAs: 'success' },
                { threshold: 5, countsAs: 'failure' },
            ],
            2,
            [
                { threshold: 5, countsAs: 'failure' }, // FNP 5+
            ]
        )
        expect(result).toBeCloseTo(80/27)
    })
})

describe('stepProbability', () => {
    it('is the success chance for a success step', () => {
        expect(stepProbability({ threshold: 4, countsAs: 'success' })).toBeCloseTo(0.5)
    })

    it('is the complement for a failure step (e.g. a save)', () => {
        expect(stepProbability({ threshold: 5, countsAs: 'failure' })).toBeCloseTo(4 / 6)
    })
})
it('lets natural 6s skip the next step (lethal hits)', () => {
    const result = resolveSequence(10, [
        { threshold: 4, countsAs: 'success', lethalOnSix: true },
        { threshold: 3, countsAs: 'success' }
    ])
    expect(result).toBeCloseTo(35 / 9)
})

it('has nothing to skip when lethal hits are the last step', () => {
    const result = resolveSequence(10, [
        { threshold: 4, countsAs: 'success', lethalOnSix: true }
    ])
    expect(result).toBeCloseTo(5)
})

it('gives no lethal hits when a 6 is not a success (threshold 7)', () => {
    const result = resolveSequence(10, [
        { threshold: 7, countsAs: 'success', lethalOnSix: true },
        { threshold: 4, countsAs: 'success' }
    ])
    expect(result).toBeCloseTo(0)
})

it('combines lethal and sustained hits: extra dice still roll the next step', () => {
    const result = resolveSequence(6, [
        { threshold: 2, countsAs: 'success', extraOnSix: 1, lethalOnSix: true },
        { threshold: 4, countsAs: 'success' }
    ])
    expect(result).toBeCloseTo(3.5)
})

it('carries on with the steps after the skipped one', () => {
    const result = resolveSequence(10, [
        { threshold: 4, countsAs: 'success', lethalOnSix: true },
        { threshold: 3, countsAs: 'success' },
        { threshold: 5, countsAs: 'failure' }
    ])
    expect(result).toBeCloseTo(70 / 27)
})

it('ignores lethalOnSix on a failure step', () => {
    const result = resolveSequence(12, [
        { threshold: 5, countsAs: 'failure', lethalOnSix: true },
        { threshold: 4, countsAs: 'success' }
    ])
    expect(result).toBeCloseTo(4)
})

describe('rerolls', () => {
    it('reroll ones: multiplies probability by 7/6', () => {
        // Without reroll: p = 3/6 = 1/2
        // With reroll ones: p * 7/6 = 7/12
        const result = stepProbability({
            threshold: 4,
            countsAs: 'success',
            rerollOnes: true
        })
        expect(result).toBeCloseTo(7 / 12)
    })

    it('reroll all: p + (1-p)*p = p*(2-p)', () => {
        // Without reroll: p = 3/6 = 1/2
        // With reroll all: p*(2-p) = 1/2 * 3/2 = 3/4
        const result = stepProbability({
            threshold: 4,
            countsAs: 'success',
            rerollAll: true
        })
        expect(result).toBeCloseTo(3 / 4)
    })

    it('combines reroll ones and reroll all', () => {
        // Without reroll: p = 3/6 = 1/2
        // After reroll ones: p1 = 7/12
        // After reroll all: p2 = p1*(2-p1) = 7/12 * 17/12 = 119/144
        const result = stepProbability({
            threshold: 4,
            countsAs: 'success',
            rerollOnes: true,
            rerollAll: true
        })
        const p1 = 7 / 12
        expect(result).toBeCloseTo(p1 * (2 - p1))
    })

    it('reroll ones has no effect when threshold is 7 (always fail)', () => {
        const result = stepProbability({
            threshold: 7,
            countsAs: 'success',
            rerollOnes: true
        })
        expect(result).toBeCloseTo(0)
    })

    it('reroll all has no effect when threshold is 1 (always succeed)', () => {
        const result = stepProbability({
            threshold: 1,
            countsAs: 'success',
            rerollAll: true
        })
        expect(result).toBeCloseTo(1)
    })

    it('reroll ones applies to resolveSequence', () => {
        // 10 dice, threshold 4+, reroll ones
        // p = 7/12, result = 10 * 7/12 = 35/6
        const result = resolveSequence(10, [
            { threshold: 4, countsAs: 'success', rerollOnes: true }
        ])
        expect(result).toBeCloseTo(35 / 6)
    })

    it('reroll all applies to resolveSequence', () => {
        // 10 dice, threshold 4+, reroll all
        // p = 3/4, result = 10 * 3/4 = 7.5
        const result = resolveSequence(10, [
            { threshold: 4, countsAs: 'success', rerollAll: true }
        ])
        expect(result).toBeCloseTo(7.5)
    })

    it('combines lethal hits, sustained hits, and reroll ones', () => {
        // With lethal hits, sustained hits, and reroll ones:
        // P(6) = 7/36 (natural 6s skip next step, plus rerolled 1s that become 6s)
        // P(success with reroll) = 7/12
        // P(other successes) = 7/12 - 7/36 = 21/36 - 7/36 = 14/36 = 7/18
        // Extra dice from sustained: 1 * 7/36 = 7/36
        // Total that roll next step: 7/18 + 7/36 = 14/36 + 7/36 = 21/36 = 7/12
        // Next step (threshold 3+): p = 4/6 = 2/3
        // Result: 10 * (7/36 + 7/12 * 2/3) = 10 * (7/36 + 14/36) = 10 * 21/36 = 210/36 = 35/6
        const result = resolveSequence(10, [
            { 
                threshold: 4, 
                countsAs: 'success', 
                lethalOnSix: true,
                extraOnSix: 1,
                rerollOnes: true
            },
            { threshold: 3, countsAs: 'success' }
        ])
        expect(result).toBeCloseTo(35 / 6)
    })

    it('combines lethal hits, sustained hits, and reroll all', () => {
        // With lethal hits, sustained hits, and reroll all:
        // P(6) = 1/6 (skip next step)
        // P(other successes) = (p - 1/6) + (1-p) * p = (1/2 - 1/6) + (1/2) * (1/2) = 1/3 + 1/4 = 7/12
        // Extra dice from sustained: 1 * 1/6 = 1/6
        // Total that roll next step: 7/12 + 1/6 = 7/12 + 2/12 = 9/12 = 3/4
        // Next step (threshold 3+): p = 4/6 = 2/3
        // Result: 10 * (1/6 + 3/4 * 2/3) = 10 * (1/6 + 1/2) = 10 * 4/6 = 40/6 = 20/3
        const result = resolveSequence(10, [
            { 
                threshold: 4, 
                countsAs: 'success', 
                lethalOnSix: true,
                extraOnSix: 1,
                rerollAll: true
            },
            { threshold: 3, countsAs: 'success' }
        ])
        expect(result).toBeCloseTo(20 / 3)
    })

    it('respects criticalValue for lethal and sustained hits', () => {
        // With criticalValue = 5 and threshold 4+:
        // P(critical) = P(5 or 6) = 2/6 = 1/3
        // P(other successes) = P(4) = 1/6
        // Lethal pair factor: 1/3 + 1/6 * stepProbability(next)
        // Next step (threshold 3+): p = 2/3
        // Result: 10 * (1/3 + 1/6 * 2/3) = 10 * (1/3 + 1/9) = 10 * 4/9 = 40/9
        const result = resolveSequence(10, [
            { 
                threshold: 4, 
                countsAs: 'success', 
                lethalOnSix: true,
                criticalValue: 5
            },
            { threshold: 3, countsAs: 'success' }
        ])
        expect(result).toBeCloseTo(40 / 9)
    })

    it('criticalValue has no lethal effect when below threshold', () => {
        // With criticalValue = 3 and threshold 4+:
        // criticalValue < threshold, so no criticals count, no lethal hits
        // P(success) = 1/2 (no criticals, no lethals)
        // Next step (threshold 3+): p = 2/3
        // Result: 10 * 1/2 * 2/3 = 10/3
        const result = resolveSequence(10, [
            { 
                threshold: 4, 
                countsAs: 'success', 
                lethalOnSix: true,
                criticalValue: 3
            },
            { threshold: 3, countsAs: 'success' }
        ])
        expect(result).toBeCloseTo(10 / 3)
    })
})

describe('devastating wounds', () => {
    it('criticals skip save but go through FNP', () => {
        // 10 attacks, damage 1
        // Hit: 4+ (p=1/2), Wound: 4+ devastating (p=1/2, pCrit=1/6), Save: 5+ fail (pFail=2/3), FNP: 7+ (no effect)
        // Wounds: 10 * 1/2 = 5
        // Critical wounds: 10 * 1/2 * 1/6 = 5/6 (skip save)
        // Non-critical wounds: 5 - 5/6 = 5/3
        // After save fail: 5/3 * 2/3 = 10/9
        // Total: 5/6 + 10/9 = 15/18 + 20/18 = 35/18
        const result = resolveAttack(
            10,
            [
                { threshold: 4, countsAs: 'success' },
                { threshold: 4, countsAs: 'success', devastating: true },
                { threshold: 5, countsAs: 'failure' },
            ],
            1,
            [{ threshold: 7, countsAs: 'failure' }]
        )
        expect(result).toBeCloseTo(35 / 18)
    })

    it('devastating wounds work without FNP', () => {
        // Same calculation, no FNP step
        const result = resolveAttack(
            10,
            [
                { threshold: 4, countsAs: 'success' },
                { threshold: 4, countsAs: 'success', devastating: true },
                { threshold: 5, countsAs: 'failure' },
            ],
            1,
            []
        )
        expect(result).toBeCloseTo(35 / 18)
    })

    it('devastating wounds with reroll ones', () => {
        // pWound = 1/2, pWoundReroll = 7/12
        // pCrit = 1/6, pCritReroll = 7/36
        // Hit: 5, Wounds: 35/12, Crit: 35/36, Non-crit: 35/18
        // After save: 35/18 * 2/3 = 35/27
        // Total: 35/36 + 35/27 = 105/108 + 140/108 = 245/108
        const result = resolveAttack(
            10,
            [
                { threshold: 4, countsAs: 'success' },
                { threshold: 4, countsAs: 'success', devastating: true, rerollOnes: true },
                { threshold: 5, countsAs: 'failure' },
            ],
            1,
            [{ threshold: 7, countsAs: 'failure' }]
        )
        expect(result).toBeCloseTo(245 / 108)
    })
})