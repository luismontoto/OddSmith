import { useId } from 'react'
import { stepProbability } from '../domain/game'
import type { Step } from '../domain/types'

const FALLBACK_STEP: Step = { threshold: 4, countsAs: 'success' }

type StepOptions = {
    showExtraOnSix?: boolean
    showLethalOnSix?: boolean
    showDevastating?: boolean
    showRerollOnes?: boolean
    showRerollAll?: boolean
}

type StepListProps = {
    steps: Step[]
    minSteps?: number
    maxSteps?: number
    labels?: string[]
    firstNumber?: number
    addLabel?: string
    newStep?: Step
    onChange: (steps: Step[]) => void
    stepOptions?: StepOptions[]
    range?: 'attack' | 'defence' | 'all'
}

function formatPercentage(step: Step): string {
    const p = stepProbability(step)
    const pct = Math.round(p * 100)
    if (step.countsAs === 'success') {
        return `Éxito ${pct} %`
    }
    // failure
    if (step.threshold === 7) {
        return 'Pasa 100 %'
    }
    return `Pasa ${pct} %`
}

const THRESHOLDS_ALL = [1, 2, 3, 4, 5, 6, 7] as const
const THRESHOLDS_ATTACK = [2, 3, 4, 5, 6] as const
const THRESHOLDS_DEFENCE = [2, 3, 4, 5, 6, 7] as const
const THRESHOLD_RANGES: Record<string, readonly number[]> = {
    attack: THRESHOLDS_ATTACK,
    defence: THRESHOLDS_DEFENCE,
    all: THRESHOLDS_ALL,
}
type Threshold = typeof THRESHOLDS_ALL[number]
const thresholdLabel = (t: number) => (t === 7 ? 'Sin salvación' : `${t}+`)

export function StepList({
    steps,
    minSteps = 0,
    maxSteps = Infinity,
    labels = [],
    firstNumber = 1,
    addLabel = 'Añadir paso',
    newStep = FALLBACK_STEP,
    stepOptions = [],
    range = 'all',
    onChange,
}: StepListProps) {
    const updateStep = (index: number, patch: Partial<Step>) =>
        onChange(steps.map((s, i) => (i === index ? { ...s, ...patch } : s)) as Step[])

    const uniqueId = useId()
    const thresholds = THRESHOLD_RANGES[range]

    return (
        <div className="step-list-body">
            {steps.map((step, index) => {
                const opts = stepOptions[index]
                const hasOptions = opts && (
                    opts.showExtraOnSix ||
                    opts.showLethalOnSix ||
                    opts.showRerollOnes ||
                    opts.showRerollAll ||
                    opts.showDevastating
                )
                const stepNum = firstNumber + index
                const rerollGroup = `reroll-${uniqueId}-${index}`

                return (
                    <div className="step-card" key={index}>
                        <b className="step-label">{stepNum}. {labels[index] ?? `Paso ${stepNum}`}</b>

                        <label htmlFor={`${uniqueId}-threshold-${index}`} className="sr-only">Umbral</label>
                        <select
                            id={`${uniqueId}-threshold-${index}`}
                            className="threshold-select"
                            value={step.threshold}
                            onChange={(e) =>
                                updateStep(index, { threshold: Number(e.target.value) as Threshold })
                            }
                        >
                            {thresholds.map((t) => (
                                <option key={t} value={t}>
                                    {thresholdLabel(t)}
                                </option>
                            ))}
                        </select>

                        <span className="step-chance">{formatPercentage(step)}</span>

                        {hasOptions && (
                            <div className="step-options">
                                {opts.showRerollOnes && (
                                    <label className="pill">
                                        <input
                                            type="radio"
                                            name={rerollGroup}
                                            checked={step.rerollOnes === true}
                                            onChange={() =>
                                                updateStep(index, { rerollOnes: true, rerollAll: false })
                                            }
                                        />
                                        <span>Repetir 1s</span>
                                    </label>
                                )}
                                {opts.showRerollAll && (
                                    <label className="pill">
                                        <input
                                            type="radio"
                                            name={rerollGroup}
                                            checked={step.rerollAll === true}
                                            onChange={() =>
                                                updateStep(index, { rerollOnes: false, rerollAll: true })
                                            }
                                        />
                                        <span>Repetir todo</span>
                                    </label>
                                )}
                                {opts.showExtraOnSix && (
                                    <label className="pill">
                                        <input
                                            type="checkbox"
                                            checked={(step.extraOnSix ?? 0) > 0}
                                            onChange={(e) =>
                                                updateStep(index, { extraOnSix: e.target.checked ? 1 : 0 })
                                            }
                                        />
                                        <span>Sostenidos</span>
                                    </label>
                                )}
                                {opts.showLethalOnSix && (
                                    <label className="pill">
                                        <input
                                            type="checkbox"
                                            checked={step.lethalOnSix === true}
                                            onChange={(e) =>
                                                updateStep(index, { lethalOnSix: e.target.checked })
                                            }
                                        />
                                        <span>Letales</span>
                                    </label>
                                )}
                                {opts.showDevastating && (
                                    <label className="pill">
                                        <input
                                            type="checkbox"
                                            checked={step.devastating === true}
                                            onChange={(e) =>
                                                updateStep(index, { devastating: e.target.checked })
                                            }
                                        />
                                        <span>Devastadora</span>
                                    </label>
                                )}
                            </div>
                        )}

                        {index >= minSteps && (
                            <button
                                type="button"
                                className="remove"
                                onClick={() => onChange(steps.filter((_, i) => i !== index))}
                                aria-label={`Quitar ${labels[index] ?? `paso ${stepNum}`}`}
                            >
                                ×
                            </button>
                        )}
                    </div>
                )
            })}
            {steps.length < maxSteps && (
                <button type="button" className="add-step-btn" onClick={() => onChange([...steps, newStep])}>
                    {addLabel}
                </button>
            )}
        </div>
    )
}
