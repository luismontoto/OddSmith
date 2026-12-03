import { stepProbability } from '../domain/game'
import type { Step } from '../domain/types'
import { StepRow } from './StepRow'

const FALLBACK_STEP: Step = { threshold: 4, countsAs: 'success' }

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
    showExtraOnSix?: boolean
    showLethalOnSix?: boolean
    showRerollOnes?: boolean
    showRerollAll?: boolean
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
                             showExtraOnSix = false,
                             showLethalOnSix = false,
                             showRerollOnes = false,
                             showRerollAll = false,
                             onChange,
                         }: StepListProps) {
    const updateFirstStep = (patch: Partial<Step>) =>
        onChange(steps.map((s, i) => (i === 0 ? { ...s, ...patch } : s)))

    const hasHeaderCheckboxes = showExtraOnSix || showLethalOnSix || showRerollOnes || showRerollAll

    return (
        <section className="step-list" aria-label={title}>
            {(title || hasHeaderCheckboxes) && (
                <div className="step-list-header">
                    {title && <h2>{title}</h2>}
                    {hasHeaderCheckboxes && (
                        <div className="step-list-header-checks">
                            {showRerollOnes && (
                                <label className="header-check">
                                    <input
                                        type="checkbox"
                                        checked={steps[0]?.rerollOnes === true}
                                        onChange={(e) =>
                                            updateFirstStep({ rerollOnes: e.target.checked })
                                        }
                                    />
                                    <span>Repetir 1s</span>
                                </label>
                            )}
                            {showRerollAll && (
                                <label className="header-check">
                                    <input
                                        type="checkbox"
                                        checked={steps[0]?.rerollAll === true}
                                        onChange={(e) =>
                                            updateFirstStep({ rerollAll: e.target.checked })
                                        }
                                    />
                                    <span>Repetir todo</span>
                                </label>
                            )}
                            {showExtraOnSix && (
                                <label className="header-check">
                                    <input
                                        type="checkbox"
                                        checked={(steps[0]?.extraOnSix ?? 0) > 0}
                                        onChange={(e) =>
                                            updateFirstStep({ extraOnSix: e.target.checked ? 1 : 0 })
                                        }
                                    />
                                    <span>Sostenidos</span>
                                </label>
                            )}
                            {showLethalOnSix && (
                                <label className="header-check">
                                    <input
                                        type="checkbox"
                                        checked={steps[0]?.lethalOnSix === true}
                                        onChange={(e) =>
                                            updateFirstStep({ lethalOnSix: e.target.checked })
                                        }
                                    />
                                    <span>Letales</span>
                                </label>
                            )}
                        </div>
                    )}
                </div>
            )}
            {steps.map((step, index) => (
                <div className="step-item" key={index}>
                    <span className="step-number">{firstNumber + index}</span>
                    {labels[index] && <span className="step-name">{labels[index]}</span>}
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
            ))}
            {steps.length < maxSteps && (
                <button type="button" onClick={() => onChange([...steps, newStep])}>
                    {addLabel}
                </button>
            )}
        </section>
    )
}
