import { useId } from 'react'
import type { Threshold } from '../domain/probability'
import type { Step } from '../domain/types'

const THRESHOLDS_ALL: Threshold[] = [1, 2, 3, 4, 5, 6, 7]
const THRESHOLDS_ATTACK: Threshold[] = [2, 3, 4, 5, 6]
const THRESHOLDS_DEFENCE: Threshold[] = [2, 3, 4, 5, 6, 7]

const THRESHOLD_RANGES: Record<string, Threshold[]> = {
    attack: THRESHOLDS_ATTACK,
    defence: THRESHOLDS_DEFENCE,
    all: THRESHOLDS_ALL,
}

const COUNTS_AS_LABELS: Record<Step['countsAs'], string> = {
  success: 'Éxito',
  failure: 'Fallo',
}

const thresholdLabel = (t: Threshold) => (t === 7 ? 'Sin salvación' : `${t}+`)

type StepRowProps = {
    step: Step
    onChange: (step: Step) => void
    hideCountsAs?: boolean
    range?: 'attack' | 'defence' | 'all'
}

export function StepRow({
    step,
    onChange,
    hideCountsAs = false,
    range = 'all',
}: StepRowProps) {
    const id = useId()
    const thresholdId = `${id}-threshold`
    const countsAsId = `${id}-counts-as`

    const thresholds = THRESHOLD_RANGES[range]

    // If current threshold is not in range, clamp to nearest valid value
    const clampedThreshold = thresholds.includes(step.threshold)
        ? step.threshold
        : step.threshold < thresholds[0]
            ? thresholds[0]
            : thresholds[thresholds.length - 1]

    return (
        <div className="step-row">
            <label htmlFor={thresholdId} className="sr-only">Umbral</label>
            <select
                id={thresholdId}
                className="threshold-select"
                value={clampedThreshold}
                onChange={(e) => {
                    const newThreshold = Number(e.target.value) as Threshold
                    if (newThreshold !== clampedThreshold) {
                        onChange({ ...step, threshold: newThreshold })
                    }
                }}
            >
                {thresholds.map((t) => (
                    <option key={t} value={t}>
                        {thresholdLabel(t)}
                    </option>
                ))}
            </select>

            {!hideCountsAs && (
                <>
                    <label htmlFor={countsAsId} className="sr-only">Cuenta como</label>
                    <select
                        id={countsAsId}
                        value={step.countsAs}
                        onChange={(e) =>
                            onChange({ ...step, countsAs: e.target.value as Step['countsAs'] })
                        }
                    >
                        {Object.entries(COUNTS_AS_LABELS).map(([value, label]) => (
                            <option key={value} value={value}>
                                {label}
                            </option>
                        ))}
                    </select>
                </>
            )}
        </div>
    )
}
