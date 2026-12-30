import type { Step } from './types'
import { successProbability } from './probability'


const applyStep: Record<Step['countsAs'], (p: number, step: Step) => number> = {
    success: (p, step) => {
        let result = p
        const isAuto = step.threshold === 'auto'
        // Reroll 1s: si sacas 1, repites. Multiplica la probabilidad por 7/6.
        if (!isAuto && step.rerollOnes && result > 0 && result < 1) {
            result = result * 7 / 6
        }
        // Reroll all: si fallas, repites. Nueva probabilidad: p + (1-p)*p = p*(2-p)
        if (!isAuto && step.rerollAll && result > 0 && result < 1) {
            result = result + (1 - result) * result
        }
        // Critical only counts if there's a die roll and criticalValue >= threshold
        const criticalValue = step.criticalValue ?? 6
        const pCritical = step.threshold !== 'auto' && criticalValue >= step.threshold ? (7 - criticalValue) / 6 : 0
        return result + (result > 0 ? (step.extraOnSix ?? 0) * pCritical : 0)
    },
    failure: (p) => 1 - p,
}

export function stepProbability(step: Step): number {
    return applyStep[step.countsAs](successProbability(step.threshold), step);
}

// Lethal hits: natural 6s skip the next step (e.g. they wound without rolling).
// The other hits, plus any extra dice from sustained hits, still roll it.
function lethalPairFactor(step: Step, next: Step): number {
    const p = successProbability(step.threshold);
    const criticalValue = step.criticalValue ?? 6;
    // Critical only counts if there's a die roll and criticalValue is also a success
    const pCritical = step.threshold !== 'auto' && criticalValue >= step.threshold ? (7 - criticalValue) / 6 : 0;
    
    // Calculate probabilities accounting for rerolls
    let sixes: number;
    let otherHits: number;
    
    if (step.rerollOnes && p > 0 && p < 1) {
        // With reroll ones: P(critical) = pCritical + 1/6 * pCritical = pCritical * 7/6
        sixes = pCritical * 7 / 6;
        // P(success with reroll) = p * 7/6
        const pWithReroll = p * 7 / 6;
        otherHits = pWithReroll - sixes;
    } else {
        sixes = pCritical;
        otherHits = p - sixes;
    }
    
    // Apply reroll all to other hits (not sixes, as they skip the next step)
    if (step.rerollAll && otherHits > 0 && otherHits < 5/6) {
        // With reroll all: failed dice are rerolled
        // P(success excluding 6s) = P(success excluding 6s) + P(failure) * P(success)
        // But we need to exclude 6s from the calculation
        const failChance = 1 - p;
        otherHits = otherHits + failChance * p;
    }
    
    const extraDice = (step.extraOnSix ?? 0) * sixes;
    return sixes + (otherHits + extraDice) * stepProbability(next);
}

function hasLethalNext(step: Step, next: Step | undefined): next is Step {
    if (step.countsAs !== 'success' || step.lethalOnSix !== true || next === undefined) {
        return false
    }
    // Auto-hit: no die roll, no criticals, lethal doesn't apply
    if (step.threshold === 'auto') return false
    // Lethal only counts if criticalValue is also a success (criticalValue >= threshold)
    const criticalValue = step.criticalValue ?? 6
    return criticalValue >= step.threshold
}

// Devastating wounds: criticals (≥ criticalValue) skip the next step (save).
// Non-critical hits and extra dice from sustained still go through the save.
function devastatingPairFactor(step: Step, next: Step): number {
    const pBase = successProbability(step.threshold);
    const criticalValue = step.criticalValue ?? 6;
    const pCritBase = step.threshold !== 'auto' && criticalValue >= step.threshold ? (7 - criticalValue) / 6 : 0;

    // Success probability with rerolls (without extras)
    let pSuccess = pBase;
    if (step.rerollOnes && pSuccess > 0 && pSuccess < 1) {
        pSuccess = pSuccess * 7 / 6;
    }
    if (step.rerollAll && pSuccess > 0 && pSuccess < 1) {
        pSuccess = pSuccess + (1 - pSuccess) * pSuccess;
    }

    // Critical probability with rerolls (only rerollOnes, matching existing behavior)
    let pCrit = pCritBase;
    if (step.rerollOnes && pCrit > 0) {
        pCrit = pCrit * 7 / 6;
    }

    // Non-critical hits = successes - criticals
    const pNonCrit = pSuccess - pCrit;

    // Extra dice from sustained (generated from criticals, go through save)
    const pExtra = (step.extraOnSix ?? 0) * pCrit;

    // Save fail probability
    const pSaveFail = stepProbability(next);

    // Criticals skip save + (non-crits + extras) go through save
    return pCrit + (pNonCrit + pExtra) * pSaveFail;
}

function hasDevastatingNext(step: Step, next: Step | undefined): next is Step {
    if (step.countsAs !== 'success' || step.devastating !== true || next === undefined) {
        return false;
    }
    // Auto-hit: no die roll, no criticals, devastating doesn't apply
    if (step.threshold === 'auto') return false;
    const criticalValue = step.criticalValue ?? 6;
    return criticalValue >= step.threshold && next.countsAs === 'failure';
}

export function resolveSequence(initialCount: number, steps: Step[]): number {
    let count = initialCount;
    let index = 0;
    while (index < steps.length) {
        const step = steps[index];
        const next = steps[index + 1];
        if (hasDevastatingNext(step, next)) {
            count = count * devastatingPairFactor(step, next);
            index += 2;
        } else if (hasLethalNext(step, next)) {
            count = count * lethalPairFactor(step, next);
            index += 2;
        } else {
            count = count * stepProbability(step);
            index += 1;
        }
    }
    return count;
}

function binomialCoeff(n: number, k: number): number {
    if (k < 0 || k > n) return 0;
    if (k === 0 || k === n) return 1;
    let result = 1;
    for (let i = 0; i < k; i++) {
        result = result * (n - i) / (i + 1);
    }
    return result;
}

/** P(k wounds pass FNP) when rolling `damage` dice, each with P(fail) = pFail */
function fnpDistribution(damage: number, pFail: number): number[] {
    const pSave = 1 - pFail;
    const probs: number[] = [];
    for (let k = 0; k <= damage; k++) {
        probs.push(binomialCoeff(damage, k) * Math.pow(pFail, k) * Math.pow(pSave, damage - k));
    }
    return probs;
}

/** "Daño que pasa": linear, no overflow. expectedUnsaves × damage × pFailFNP */
export function computeDamagePassing(
    expectedUnsaves: number,
    damage: number,
    pFailFNP: number,
): number {
    return expectedUnsaves * damage * pFailFNP;
}

/**
 * "Miniaturas muertas" with unlimited models.
 *
 * Maintains dist[d] = P(unit has lost exactly d total wounds).
 * For each expected unsaved wound (integer part: full iteration; fractional
 * part: Bernoulli-weighted iteration), resolve damage point-by-point:
 *
 *   remaining = W - (d % W)
 *   k ~ Binomial(damage, pFailFNP)
 *   new_d = d + min(k, remaining)
 *
 * Returns X = Σ floor(d / W) × dist[d].
 */
export function computeModelsKilled(
    expectedUnsaves: number,
    damage: number,
    pFailFNP: number,
    woundsPerModel: number,
): number {
    const fnpDist = fnpDistribution(damage, pFailFNP);

    let dist = new Map<number, number>();
    dist.set(0, 1.0);

    const nFull = Math.floor(expectedUnsaves);
    const frac = expectedUnsaves - nFull;

    // Full iterations
    for (let i = 0; i < nFull; i++) {
        const newDist = new Map<number, number>();
        for (const [d, prob] of dist) {
            const remaining = woundsPerModel - (d % woundsPerModel);
            for (let k = 0; k <= damage; k++) {
                const pK = fnpDist[k];
                if (pK === 0) continue;
                const newD = d + Math.min(k, remaining);
                newDist.set(newD, (newDist.get(newD) ?? 0) + prob * pK);
            }
        }
        dist = newDist;
    }

    // Partial iteration (fractional unsaved wound)
    if (frac > 1e-10) {
        const newDist = new Map<number, number>();
        for (const [d, prob] of dist) {
            // No additional wound: prob × (1 - frac)
            newDist.set(d, (newDist.get(d) ?? 0) + prob * (1 - frac));

            const remaining = woundsPerModel - (d % woundsPerModel);
            for (let k = 0; k <= damage; k++) {
                const pK = fnpDist[k];
                if (pK === 0) continue;
                const newD = d + Math.min(k, remaining);
                newDist.set(newD, (newDist.get(newD) ?? 0) + prob * frac * pK);
            }
        }
        dist = newDist;
    }

    let modelsKilled = 0;
    for (const [d, prob] of dist) {
        modelsKilled += Math.floor(d / woundsPerModel) * prob;
    }

    return modelsKilled;
}