import { stepProbability } from '../domain/game'
import type { Step } from '../domain/types'
import { StepRow } from './StepRow'

const FALLBACK_STEP: Step = { threshold: 4, countsAs: 'success' }

type StepOptions = {
    showExtraOnSix?: boolean
    showLethalOnSix?: boolean
    showRerollOnes?: boolean
    showRerollAll?: boolean
}

type StepListProps = {
    title?: string
    steps: Step[]
    minSteps?: number
    maxSteps?: number
    labels?: string[]
    firstNumber?: number
    addLabel?: string
    editableCountsAs?: boolean
    newStep?: Step
    onChange: (steps: Step[]) => void
    stepOptions?: StepOptions[]
}

export function StepList({
                             title,
                             steps,
                             minSteps = 0,
                             maxSteps = Infinity,
                             labels = [],
                             firstNumber = 1,
                             addLabel = 'Añadir paso',
                             editableCountsAs = true,
                             newStep = FALLBACK_STEP,
                             stepOptions = [],
                             onChange,
                         }: StepListProps) {
    const updateStep = (index: number, patch: Partial<Step>) =>
        onChange(steps.map((s, i) => (i === index ? { ...s, ...patch } : s)))

    return (
        <section className="step-list" aria-label={title}>
            {title && <h2>{title}</h2>}
            {steps.map((step, index) => {
                const opts = stepOptions[index]
                const hasOptions = opts && (opts.showExtraOnSix || opts.showLethalOnSix || opts.showRerollOnes || opts.showRerollAll)
                
                return (
                    <div className="step-card" key={index}>
                        <div className="step-card-header">
                            <span className="step-number">{firstNumber + index}</span>
                            {labels[index] && <span className="step-name">{labels[index]}</span>}
                            {hasOptions && (
                                <div className="step-options">
                                    {opts.showRerollOnes && (
                                        <label className="header-check">
                                            <input
                                                type="checkbox"
                                                checked={step.rerollOnes === true}
                                                onChange={(e) =>
                                                    updateStep(index, { rerollOnes: e.target.checked })
                                                }
                                            />
                                            <span>Repetir 1s</span>
                                        </label>
                                    )}
                                    {opts.showRerollAll && (
                                        <label className="header-check">
                                            <input
                                                type="checkbox"
                                                checked={step.rerollAll === true}
                                                onChange={(e) =>
                                                    updateStep(index, { rerollAll: e.target.checked })
                                                }
                                            />
                                            <span>Repetir todo</span>
                                        </label>
                                    )}
                                    {opts.showExtraOnSix && (
                                        <label className="header-check">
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
                                        <label className="header-check">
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
                                </div>
                            )}
                        </div>
                        <div className="step-card-body">
                            <StepRow
                                step={step}
                                hideCountsAs={!editableCountsAs || index < minSteps}
                                onChange={(updated) =>
                                    onChange(steps.map((s, i) => (i === index ? updated : s)))
                                }
                            />
                            <span
                                className="chance"
                                title="Probabilidad de que el ataque continúe"
                            >
                                {Math.round(stepProbability(step) * 100)} %
                            </span>
                            {index >= minSteps && (
                                <button
                                    type="button"
                                    className="remove"
                                    onClick={() => onChange(steps.filter((_, i) => i !== index))}
                                >
                                    Quitar {labels[index] ?? `paso ${firstNumber + index}`}
                                </button>
                            )}
                        </div>
                    </div>
                )
            })}
            {steps.length < maxSteps && (
                <button type="button" onClick={() => onChange([...steps, newStep])}>
                    {addLabel}
                </button>
            )}
        </section>
    )
}
