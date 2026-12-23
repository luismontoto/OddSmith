import type { Step } from './types'
import { successProbability } from './probability'


const applyStep: Record<Step['countsAs'], (p: number, step: Step) => number> = {
    success: (p, step) => {
        let result = p
        // Reroll 1s: si sacas 1, repites. Multiplica la probabilidad por 7/6.
        if (step.rerollOnes && result > 0 && result < 1) {
            result = result * 7 / 6
        }
        // Reroll all: si fallas, repites. Nueva probabilidad: p + (1-p)*p = p*(2-p)
        if (step.rerollAll && result > 0 && result < 1) {
            result = result + (1 - result) * result
        }
        // Extra dice from sustained hits (critical value generates extra dice)
        // Critical only counts if it's also a success (criticalValue >= threshold)
        const criticalValue = step.criticalValue ?? 6
        const pCritical = criticalValue >= step.threshold ? (7 - criticalValue) / 6 : 0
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
    // Critical only counts if it's also a success (criticalValue >= threshold)
    const pCritical = criticalValue >= step.threshold ? (7 - criticalValue) / 6 : 0;
    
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
    // Lethal only counts if criticalValue is also a success (criticalValue >= threshold)
    const criticalValue = step.criticalValue ?? 6
    return criticalValue >= step.threshold
}

export function resolveSequence(initialCount: number, steps: Step[]): number {
    let count = initialCount;
    let index = 0;
    while (index < steps.length) {
        const step = steps[index];
        const next = steps[index + 1];
        if (hasLethalNext(step, next)) {
            count = count * lethalPairFactor(step, next);
            index += 2;
        } else {
            count = count * stepProbability(step);
            index += 1;
        }
    }
    return count;
}

export function resolveAttack(
    initialCount: number,
    preDamageSteps: Step[],
    damage: number,
    postDamageSteps: Step[]
): number {
    // Check if Wound (step 1) has devastating wounds
    const hitStep = preDamageSteps[0];
    const woundStep = preDamageSteps[1];
    const saveStep = preDamageSteps[2];
    const hasDevastating = woundStep?.devastating === true && woundStep.countsAs === 'success';
    
    if (hasDevastating && saveStep) {
        // Devastating wounds: criticals skip save
        const criticalValue = woundStep.criticalValue ?? 6;
        const pWound = successProbability(woundStep.threshold);
        const pCritical = criticalValue >= woundStep.threshold ? (7 - criticalValue) / 6 : 0;
        
        // Resolve Hit step
        const hitCount = resolveSequence(initialCount, [hitStep]);
        
        // Apply rerolls to wound probability
        let pWoundWithRerolls = pWound;
        if (woundStep.rerollOnes && pWound > 0 && pWound < 1) {
            pWoundWithRerolls = pWound * 7 / 6;
        }
        if (woundStep.rerollAll && pWoundWithRerolls > 0 && pWoundWithRerolls < 1) {
            pWoundWithRerolls = pWoundWithRerolls + (1 - pWoundWithRerolls) * pWoundWithRerolls;
        }
        
        // Criticals with rerolls
        let pCriticalWithRerolls = pCritical;
        if (woundStep.rerollOnes && pCritical > 0) {
            pCriticalWithRerolls = pCritical * 7 / 6;
        }
        
        const wounds = hitCount * pWoundWithRerolls;
        const criticalWounds = hitCount * pCriticalWithRerolls;
        const nonCriticalWounds = wounds - criticalWounds;
        
        // Non-criticals go through save
        const saveFailProbability = saveStep.countsAs === 'failure' 
            ? 1 - successProbability(saveStep.threshold)
            : successProbability(saveStep.threshold);
        const woundsAfterSave = nonCriticalWounds * saveFailProbability;
        
        // Criticals + survived wounds deal damage
        const totalWounds = criticalWounds + woundsAfterSave;
        const damagePoints = totalWounds * damage;
        
        // Go through FNP if present
        if (postDamageSteps.length > 0) {
            return resolveSequence(damagePoints, postDamageSteps);
        }
        return damagePoints;
    }
    
    // Normal flow
    const notSaved = resolveSequence(initialCount, preDamageSteps);
    const damagePoints = notSaved * damage;
    return resolveSequence(damagePoints, postDamageSteps);
}

export type OverflowResult = {
    woundsLost: number
    modelsKilled: number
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

export function resolveAttackWithOverflow(
    attackCount: number,
    preDamageSteps: Step[],
    damage: number,
    postDamageSteps: Step[],
    woundsPerModel: number,
    modelCount: number
): OverflowResult {
    const expectedUnsaves = resolveSequence(attackCount, preDamageSteps);

    const pFailFNP = postDamageSteps.length > 0
        ? stepProbability(postDamageSteps[0])
        : 1;

    const capacity = woundsPerModel * modelCount;

    // dist[d] = P(unit has lost exactly d total wounds)
    let dist = new Map<number, number>();
    dist.set(0, 1.0);

    const fnpDist = fnpDistribution(damage, pFailFNP);

    for (let i = 0; i < expectedUnsaves; i++) {
        const newDist = new Map<number, number>();

        for (const [d, prob] of dist) {
            if (prob === 0) continue;

            // All models dead — nothing more can happen
            if (d >= capacity) {
                newDist.set(d, (newDist.get(d) ?? 0) + prob);
                continue;
            }

            const remaining = woundsPerModel - (d % woundsPerModel);

            for (let k = 0; k <= damage; k++) {
                const pK = fnpDist[k];
                if (pK === 0) continue;
                const newD = Math.min(d + Math.min(k, remaining), capacity);
                newDist.set(newD, (newDist.get(newD) ?? 0) + prob * pK);
            }
        }

        dist = newDist;
    }

    let woundsLost = 0;
    let modelsKilled = 0;
    for (const [d, prob] of dist) {
        woundsLost += d * prob;
        modelsKilled += Math.floor(d / woundsPerModel) * prob;
    }

    return { woundsLost, modelsKilled };
}