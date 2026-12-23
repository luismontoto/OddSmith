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

    const remainingWounds = Array(modelCount).fill(woundsPerModel);

    for (let i = 0; i < expectedUnsaves; i++) {
        // Find alive model with fewest remaining wounds (focus fire)
        let minIdx = -1;
        for (let j = 0; j < modelCount; j++) {
            if (remainingWounds[j] <= 0) continue;
            if (minIdx === -1 || remainingWounds[j] < remainingWounds[minIdx]) {
                minIdx = j;
            }
        }

        if (minIdx === -1) break; // all models are dead

        const woundsAtRisk = Math.min(damage, remainingWounds[minIdx]);
        const expectedLost = woundsAtRisk * pFailFNP;
        remainingWounds[minIdx] -= expectedLost;
        if (remainingWounds[minIdx] <= 0) remainingWounds[minIdx] = 0;
    }

    const totalWounds = woundsPerModel * modelCount;
    const sumRemaining = remainingWounds.reduce((a, b) => a + b, 0);
    const woundsLost = totalWounds - sumRemaining;
    const modelsKilled = remainingWounds.filter(w => w <= 0).length;

    return { woundsLost, modelsKilled };
}