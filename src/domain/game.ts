import type { Step } from './types'
import { successProbability } from './probability'


const applyStep: Record<Step['countsAs'], (p: number, step: Step) => number> = {
    success: (p, step) => p + (p > 0 ? (step.extraOnSix ?? 0) / 6 : 0),
    failure: (p) => 1 - p,
}

export function stepProbability(step: Step): number {
    return applyStep[step.countsAs](successProbability(step.threshold), step);
}

// Lethal hits: natural 6s skip the next step (e.g. they wound without rolling).
// The other hits, plus any extra dice from sustained hits, still roll it.
function lethalPairFactor(step: Step, next: Step): number {
    const p = successProbability(step.threshold);
    const sixes = p > 0 ? 1 / 6 : 0;
    const extraDice = (step.extraOnSix ?? 0) * sixes;
    const otherHits = p - sixes;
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