import { describe, it, expect } from 'vitest'
import { computeDamagePassing, computeModelsKilled, resolveSequence, stepProbability } from '../../src/domain/game'
import type { Step } from '../../src/domain/types'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const p = (35 / 36) ** 2 // prob de herida no salvada en el test 2

// ---------------------------------------------------------------------------
// Tests: Daño que pasa
// ---------------------------------------------------------------------------

describe('computeDamagePassing', () => {
    it('1 ataque, p=1, D2, FNP 4+ → 1.00', () => {
        // expectedUnsaves = 1, damage = 2, pFailFNP = 0.5
        // daño = 1 × 2 × 0.5 = 1.00
        const result = computeDamagePassing(1, 2, 0.5)
        expect(result).toBeCloseTo(1.0)
    })

    it('11 ataques, p=(35/36)², D2, FNP 4+ → 10.40', () => {
        // expectedUnsaves = 11 × (35/36)² ≈ 10.397
        // daño = 10.397 × 2 × 0.5 ≈ 10.40
        const expectedUnsaves = 11 * p
        const result = computeDamagePassing(expectedUnsaves, 2, 0.5)
        expect(result).toBeCloseTo(10.4, 1)
    })

    it('sin FNP (pFailFNP = 1): daño = expectedUnsaves × damage', () => {
        // Sin FNP toda la herida pasa: daño = 3 × 4 = 12
        expect(computeDamagePassing(3, 4, 1)).toBeCloseTo(12)
        expect(computeDamagePassing(0.5, 6, 1)).toBeCloseTo(3)
        expect(computeDamagePassing(10, 1, 1)).toBeCloseTo(10)
    })

    it('con 0 ataques: daño = 0', () => {
        expect(computeDamagePassing(0, 2, 0.5)).toBe(0)
        expect(computeDamagePassing(0, 10, 1)).toBe(0)
        expect(computeDamagePassing(0, 0, 0.5)).toBe(0)
    })

    it('con daño 0: daño = 0 independientemente de otros parámetros', () => {
        expect(computeDamagePassing(5, 0, 0.5)).toBe(0)
        expect(computeDamagePassing(100, 0, 1)).toBe(0)
        expect(computeDamagePassing(2.5, 0, 0.8)).toBe(0)
    })

    it('NO depende de woundsPerModel ni modelCount (solo usa 3 parámetros)', () => {
        // computeDamagePassing(expectedUnsaves, damage, pFailFNP) no tiene
        // parámetros W ni N. Verificamos que el resultado es idéntico
        // sin importar qué valores de W/N se usarían en computeModelsKilled.
        const dp1 = computeDamagePassing(5, 3, 0.5)
        const dp2 = computeDamagePassing(5, 3, 0.5)
        expect(dp1).toBe(dp2)
        // La fórmula es puramente lineal: E × D × pFailFNP
        expect(dp1).toBeCloseTo(5 * 3 * 0.5)
    })

    it('con expectedUnsaves fraccionario: 2.5 × 4 × 0.5 = 5.0', () => {
        expect(computeDamagePassing(2.5, 4, 0.5)).toBeCloseTo(5.0)
    })
})

// ---------------------------------------------------------------------------
// Tests: Miniaturas muertas (distribución discreta, modelos ilimitados)
// ---------------------------------------------------------------------------

describe('computeModelsKilled', () => {
    it('1 ataque, p=1, D2, W1, FNP 4+ → 0.75', () => {
        // expectedUnsaves = 1, damage = 2, pFailFNP = 0.5, W = 1
        //
        // dist = {0: 1.0}
        // Ataque 1: d=0, remaining = 1. k ~ Bin(2, 0.5).
        //   k=0 (0.25): d'=0
        //   k=1 (0.50): d'=min(1,1)=1
        //   k=2 (0.25): d'=min(2,1)=1
        // dist = {0: 0.25, 1: 0.75}
        // X = floor(0/1)×0.25 + floor(1/1)×0.75 = 0.75
        const result = computeModelsKilled(1, 2, 0.5, 1)
        expect(result).toBeCloseTo(0.75)
    })

    it('11 ataques, p=(35/36)², D2, W3, FNP 4+ → 2.92', () => {
        // expectedUnsaves = 11 × (35/36)² ≈ 10.397
        // damage = 2, pFailFNP = 0.5, W = 3
        // 10 iteraciones completas + 1 parcial (frac ≈ 0.397)
        const expectedUnsaves = 11 * p
        const result = computeModelsKilled(expectedUnsaves, 2, 0.5, 3)
        expect(result).toBeCloseTo(2.92, 1)
    })

    // -----------------------------------------------------------------------
    // Tests adicionales
    // -----------------------------------------------------------------------

    it('sin FNP (pFailFNP = 1): 2 heridas D1 W2 → 1 miniatura muerta', () => {
        // expectedUnsaves = 2, damage = 1, pFailFNP = 1, W = 2
        // Cada iteración añade exactamente 1 herida (k=1 siempre).
        // Iter 1: d=0 → d'=1
        // Iter 2: d=1, remaining=2-(1%2)=1 → d'=2
        // dist = {2: 1.0}
        // X = floor(2/2) × 1.0 = 1.0
        const result = computeModelsKilled(2, 1, 1, 2)
        expect(result).toBeCloseTo(1.0)
    })

    it('sin FNP (pFailFNP = 1): 3 heridas D1 W2 → 1 miniatura (floor(3/2))', () => {
        // expectedUnsaves = 3, damage = 1, pFailFNP = 1, W = 2
        // Iter 1: d=0 → d'=1
        // Iter 2: d=1, remaining=1 → d'=2
        // Iter 3: d=2, remaining=2 → d'=3
        // dist = {3: 1.0}
        // X = floor(3/2) = 1.0 (la 3ª herida empieza el 2º modelo pero no lo mata)
        const result = computeModelsKilled(3, 1, 1, 2)
        expect(result).toBeCloseTo(1.0)
    })

    it('con 0 ataques: muertas = 0', () => {
        expect(computeModelsKilled(0, 2, 0.5, 1)).toBe(0)
        expect(computeModelsKilled(0, 4, 1, 3)).toBe(0)
    })

    it('con daño 0: muertas = 0 (no se acumulan heridas)', () => {
        // fnpDistribution(0, pFail) = [1.0] → k=0 siempre
        // Cada iteración: newD = d + min(0, remaining) = d → no cambia
        expect(computeModelsKilled(5, 0, 0.5, 1)).toBe(0)
        expect(computeModelsKilled(10, 0, 1, 2)).toBe(0)
    })

    it('heridas por miniatura muy grandes: sin overflow práctico', () => {
        // expectedUnsaves = 2, damage = 1, pFailFNP = 1, W = 1000
        // Solo 2 heridas acumuladas sobre un modelo de 1000 heridas.
        // floor(2 / 1000) = 0 → 0 miniaturas muertas.
        const result = computeModelsKilled(2, 1, 1, 1000)
        expect(result).toBe(0)
    })

    it('puede superar N (modelos ilimitados)', () => {
        // 10 ataques, damage = 1, pFailFNP = 1, W = 1
        // Cada ataque mata exactamente 1 miniatura.
        // 10 iteraciones → d = 10, X = floor(10/1) = 10
        // Aunque N = 5, el resultado es 10 > 5.
        const result = computeModelsKilled(10, 1, 1, 1)
        expect(result).toBeCloseTo(10)
        // Verificamos que supera un N ficticio
        expect(result).toBeGreaterThan(5)
    })

    it('expectedUnsaves fraccionario (0.5): medio ataque D1 pFail=1 W1 → 0.5', () => {
        // nFull = 0, frac = 0.5
        // Partial iteration:
        //   d=0 (1.0):
        //     stay (1-frac=0.5): d=0, prob=0.5
        //     wound (frac=0.5): k=1, newD=min(1,1)=1, prob=0.5
        // dist = {0: 0.5, 1: 0.5}
        // X = floor(0/1)×0.5 + floor(1/1)×0.5 = 0.5
        const result = computeModelsKilled(0.5, 1, 1, 1)
        expect(result).toBeCloseTo(0.5)
    })

    it('expectedUnsaves fraccionario (2.5) D2 pFail=0.5 W2 → valor consistente', () => {
        // Verificación manual de la traza completa:
        // nFull=2, frac=0.5
        // Iter 1 (full): dist = {0: 0.25, 1: 0.5, 2: 0.25}
        // Iter 2 (full): dist = {0: 0.0625, 1: 0.25, 2: 0.5, 3: 0.125, 4: 0.0625}
        // Partial (frac=0.5): se aplica Bernoulli a cada rama.
        // X esperado = 0.96875
        const result = computeModelsKilled(2.5, 2, 0.5, 2)
        expect(result).toBeCloseTo(0.96875, 4)
    })

    it('expectedUnsaves fraccionario (2.5) daño que pasa: lineal sin overflow', () => {
        // daño = 2.5 × 2 × 0.5 = 2.5
        const dp = computeDamagePassing(2.5, 2, 0.5)
        expect(dp).toBeCloseTo(2.5)
    })

    it('focus fire natural: daño alto en W pequeño concentra heridas', () => {
        // 1 unsaved, damage = 4, pFailFNP = 1, W = 2
        // d=0, remaining=2. k=4 (siempre). newD = min(4,2) = 2.
        // dist = {2: 1.0}, X = floor(2/2) = 1.0
        // El exceso de daño se pierde (no se aplica a la siguiente miniatura)
        const result = computeModelsKilled(1, 4, 1, 2)
        expect(result).toBeCloseTo(1.0)
    })

    it('daño parcial: con FNP fuerte, algunas heridas no pasan', () => {
        // expectedUnsaves = 1, damage = 3, pFailFNP = 1/6 (FNP 2+, muy fuerte)
        // W = 1
        // d=0, remaining=1. k ~ Bin(3, 1/6).
        //   P(k=0) = (5/6)^3 = 125/216
        //   P(k≥1) = 1 - 125/216 = 91/216
        //   newD = min(k, 1) → si k≥1, d'=1; si k=0, d'=0
        // X = 0 × 125/216 + 1 × 91/216 = 91/216 ≈ 0.4213
        const result = computeModelsKilled(1, 3, 1 / 6, 1)
        expect(result).toBeCloseTo(91 / 216)
    })
})

// ---------------------------------------------------------------------------
// Tests: Devastating Wounds (críticos saltan la salvación)
// ---------------------------------------------------------------------------

describe('devastating wounds via resolveSequence', () => {
    it('criticals skip save, non-criticals go through save', () => {
        // 10 attacks, Hit 4+ (p=1/2), Wound 4+ devastating (p=1/2, pCrit=1/6), Save 5+ (pFail=2/3)
        // hitCount = 10 × 1/2 = 5
        // criticals = 5 × 1/6 = 5/6 (skip save)
        // non-crits = 5 - 5/6 = 5/3 → after save: 5/3 × 2/3 = 10/9
        // total = 5/6 + 10/9 = 35/18
        const steps: Step[] = [
            { threshold: 4, countsAs: 'success' },
            { threshold: 4, countsAs: 'success', devastating: true },
            { threshold: 5, countsAs: 'failure' },
        ]
        const result = resolveSequence(10, steps)
        expect(result).toBeCloseTo(35 / 18)
    })

    it('devastating with FNP: damage that passes includes FNP filter', () => {
        // Same as above, then FNP 5+ (pFail=2/3)
        // expectedUnsaves = 35/18
        // damagePassing = 35/18 × 1 × 2/3 = 35/27
        const steps: Step[] = [
            { threshold: 4, countsAs: 'success' },
            { threshold: 4, countsAs: 'success', devastating: true },
            { threshold: 5, countsAs: 'failure' },
        ]
        const expectedUnsaves = resolveSequence(10, steps)
        const pFailFNP = stepProbability({ threshold: 5, countsAs: 'failure' })
        expect(computeDamagePassing(expectedUnsaves, 1, pFailFNP)).toBeCloseTo(35 / 27)
    })

    it('devastating with reroll ones', () => {
        // Hit 4+ (p=1/2), Wound 4+ devastating rerollOnes, Save 5+ (pFail=2/3)
        // hitCount = 5
        // pWound = 7/12, pCrit = 7/36
        // criticals = 5 × 7/36 = 35/36 (skip save)
        // non-crits = 5 × (7/12 - 7/36) = 5 × 7/18 = 35/18 → after save: 35/18 × 2/3 = 35/27
        // total = 35/36 + 35/27 = 245/108
        const steps: Step[] = [
            { threshold: 4, countsAs: 'success' },
            { threshold: 4, countsAs: 'success', devastating: true, rerollOnes: true },
            { threshold: 5, countsAs: 'failure' },
        ]
        const result = resolveSequence(10, steps)
        expect(result).toBeCloseTo(245 / 108)
    })

    it('devastating with sustained hits: extra dice go through save', () => {
        // Hit 4+, Wound 4+ devastating sustained (extraOnSix=1), Save 5+
        // pCrit = 1/6, pSuccess = 1/2, pNonCrit = 1/3
        // pExtra = 1 × 1/6 = 1/6 (extra dice per critical, go through save)
        // hitCount = 5
        // factor = pCrit + (pNonCrit + pExtra) × pSaveFail
        //        = 1/6 + (1/3 + 1/6) × 2/3 = 1/6 + 1/2 × 2/3 = 1/6 + 1/3 = 1/2
        // total = 5 × 1/2 = 5/2
        const steps: Step[] = [
            { threshold: 4, countsAs: 'success' },
            { threshold: 4, countsAs: 'success', devastating: true, extraOnSix: 1 },
            { threshold: 5, countsAs: 'failure' },
        ]
        const result = resolveSequence(10, steps)
        expect(result).toBeCloseTo(5 / 2)
    })

    it('devastating with criticalValue 5+: more criticals skip save', () => {
        // Hit 4+, Wound 4+ devastating criticalValue=5, Save 5+
        // pCrit = P(5+) = 2/6 = 1/3, pSuccess = 1/2, pNonCrit = 1/2 - 1/3 = 1/6
        // hitCount = 5
        // factor = 1/3 + 1/6 × 2/3 = 1/3 + 1/9 = 4/9
        // total = 5 × 4/9 = 20/9
        const steps: Step[] = [
            { threshold: 4, countsAs: 'success' },
            { threshold: 4, countsAs: 'success', devastating: true, criticalValue: 5 },
            { threshold: 5, countsAs: 'failure' },
        ]
        const result = resolveSequence(10, steps)
        expect(result).toBeCloseTo(20 / 9)
    })

    it('without devastating: all hits go through save normally', () => {
        // Same steps but WITHOUT devastating → wound × save = 1/2 × 2/3 = 1/3
        // total = 10 × 1/2 × 1/3 = 5/3 (less than with devastating: 35/18 ≈ 1.94)
        const steps: Step[] = [
            { threshold: 4, countsAs: 'success' },
            { threshold: 4, countsAs: 'success' }, // no devastating
            { threshold: 5, countsAs: 'failure' },
        ]
        const result = resolveSequence(10, steps)
        expect(result).toBeCloseTo(5 / 3)
    })
})
