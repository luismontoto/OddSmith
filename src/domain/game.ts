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
        // Extra dice from sustained hits (6s generate extra dice)
        return result + (result > 0 ? (step.extraOnSix ?? 0) / 6 : 0)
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
    
    // Calculate probabilities accounting for rerolls
    let sixes: number;
    let otherHits: number;
    
    if (step.rerollOnes && p > 0 && p < 1) {
        // With reroll ones: P(6) = 1/6 + 1/6 * 1/6 = 7/36
        sixes = 7 / 36;
        // P(success with reroll) = p * 7/6
        const pWithReroll = p * 7 / 6;
        otherHits = pWithReroll - sixes;
    } else {
        sixes = p > 0 ? 1 / 6 : 0;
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
    return step.countsAs === 'success' && step.lethalOnSix === true && next !== undefined;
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
    const notSaved = resolveSequence(initialCount, preDamageSteps);
    const damagePoints = notSaved * damage;
    return resolveSequence(damagePoints, postDamageSteps);
}