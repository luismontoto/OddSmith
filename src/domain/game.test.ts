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
