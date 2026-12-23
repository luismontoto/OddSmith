import { stepProbability } from '../domain/game'
import type { Step } from '../domain/types'
import { StepRow } from './StepRow'

const FALLBACK_STEP: Step = { threshold: 4, countsAs: 'success' }

type StepOptions = {
    showExtraOnSix?: boolean
    showLethalOnSix?: boolean
    showDevastating?: boolean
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
    criticalValue?: number
    onCriticalValueChange?: (value: number) => void
}

function formatPercentage(step: Step): string {
    const p = stepProbability(step)
    const pct = Math.round(p * 100)
    if (step.countsAs === 'success') {
        return `Éxito: ${pct} %`
    }
    // failure
    if (step.threshold === 7) {
        return '100 % pasa'
    }
    return `${pct} % pasa`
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
                              criticalValue = 6,
                              onCriticalValueChange,
                              onChange,
                          }: StepListProps) {
    const updateStep = (index: number, patch: Partial<Step>) =>
        onChange(steps.map((s, i) => (i === index ? { ...s, ...patch } : s)))

    return (
        <section className="step-list" aria-label={title}>
            {title && (
                <div className="step-list-title-row">
                    <h2>{title}</h2>
                    {onCriticalValueChange && (
                        <select
                            className="critical-value-select"
                            value={criticalValue}
                            onChange={(e) => onCriticalValueChange(Number(e.target.value))}
                        >
                            <option value={2}>Crítico en 2+</option>
                            <option value={3}>Crítico en 3+</option>
                            <option value={4}>Crítico en 4+</option>
                            <option value={5}>Crítico en 5+</option>
                            <option value={6}>Crítico en 6+</option>
                        </select>
                    )}
                </div>
            )}
            {steps.map((step, index) => {
                const opts = stepOptions[index]
                const hasOptions = opts && (
                    opts.showExtraOnSix ||
                    opts.showLethalOnSix ||
                    opts.showRerollOnes ||
                    opts.showRerollAll ||
                    opts.showDevastating
                )
                
                return (
                    <div className="step-card" key={index}>
                        <div className="step-card-row">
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
                                {formatPercentage(step)}
                            </span>
                            {index >= minSteps && (
                                <button
                                    type="button"
                                    className="remove"
                                    onClick={() => onChange(steps.filter((_, i) => i !== index))}
                                    aria-label={`Quitar ${labels[index] ?? `paso ${firstNumber + index}`}`}
                                >
                                    ×
                                </button>
                            )}
                        </div>
                        {hasOptions && (
                            <div className="step-options">
                                {opts.showRerollOnes && (
                                    <label className="chip">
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
                                    <label className="chip">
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
                                    <label className="chip">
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
                                    <label className="chip">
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
                                    <label className="chip">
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
