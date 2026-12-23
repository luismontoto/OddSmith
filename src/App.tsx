import { useState } from 'react'
import { StepList } from './components/StepList'
import { resolveSequence, stepProbability, computeDamagePassing, computeModelsKilled } from './domain/game'
import type { Step } from './domain/types'

const INITIAL_ATTACK: Step[] = [
  { threshold: 4, countsAs: 'success', criticalValue: 6 }, // impactar
  { threshold: 4, countsAs: 'success', criticalValue: 6 }, // herir
]

const INITIAL_DEFENCE: Step[] = [
  { threshold: 7, countsAs: 'failure' }, // salvación (7 = sin defensa)
]

// El FNP reduce el daño: cuenta como fallo del atacante.
const NEW_FNP: Step = { threshold: 5, countsAs: 'failure' }

function formatEs(n: number): string {
  return n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

/** Hook: input numérico que se blanquea al borrar y pone defaultValue al perder foco */
function useNumberInput(defaultValue: number) {
  const [num, setNum] = useState(defaultValue)
  const [text, setText] = useState(String(defaultValue))

  const onChange = (raw: string) => {
    setText(raw)
    if (raw !== '') setNum(Number(raw))
  }

  const onBlur = () => {
    if (text === '' || Number.isNaN(Number(text))) {
      setText(String(defaultValue))
      setNum(defaultValue)
    } else {
      const v = Number(text)
      setNum(v)
      setText(String(v))
    }
  }

  return { value: text, num, onChange, onBlur } as const
}

function App() {
  const attacks = useNumberInput(10)
  const damage = useNumberInput(1)
  const [attackSteps, setAttackSteps] = useState<Step[]>(INITIAL_ATTACK)
  // Paso 3 (salvación, siempre) y, opcionalmente, paso 4 (FNP).
  const [defenceSteps, setDefenceSteps] = useState<Step[]>(INITIAL_DEFENCE)
  const [criticalValue, setCriticalValue] = useState(6)
  const [woundsPerModel, setWoundsPerModel] = useState('')
  const [modelCount, setModelCount] = useState('')

  const [save, ...fnp] = defenceSteps
  const preDamageSteps = [...attackSteps, save]
  const expectedUnsaves = resolveSequence(attacks.num, preDamageSteps)
  const pFailFNP = fnp.length > 0 ? stepProbability(fnp[0]) : 1
  const damagePassing = computeDamagePassing(expectedUnsaves, damage.num, pFailFNP)
  const W = Number(woundsPerModel)
  const showModelsKilled = W > 0
  const modelsKilled = showModelsKilled
      ? computeModelsKilled(expectedUnsaves, damage.num, pFailFNP, W)
      : 0
  const N = Number(modelCount) || 0

  return (
      <div className="app-layout">
        <main>
          <h1>OddSmith</h1>

          <div className="inputs-card">
            <div className="field">
              <label htmlFor="attacks">Ataques</label>
              <input
                  id="attacks"
                  type="number"
                  min={0}
                  value={attacks.value}
                  onChange={(e) => attacks.onChange(e.target.value)}
                  onBlur={attacks.onBlur}
              />
            </div>
            <div className="field">
              <label htmlFor="damage">Daño por herida</label>
              <input
                  id="damage"
                  type="number"
                  min={0}
                  value={damage.value}
                  onChange={(e) => damage.onChange(e.target.value)}
                  onBlur={damage.onBlur}
              />
            </div>
            <div className="field">
              <label htmlFor="woundsPerModel">Heridas por miniatura</label>
              <input
                  id="woundsPerModel"
                  type="number"
                  min={0}
                  placeholder="opcional"
                  value={woundsPerModel}
                  onChange={(e) => setWoundsPerModel(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="modelCount">Número de miniaturas</label>
              <input
                  id="modelCount"
                  type="number"
                  min={0}
                  placeholder="opcional"
                  value={modelCount}
                  onChange={(e) => setModelCount(e.target.value)}
              />
            </div>
          </div>

          <h2>
            Atacante
            {' '}
            <select
                className="critical-value-select"
                value={criticalValue}
                onChange={(e) => {
                  const value = Number(e.target.value)
                  setCriticalValue(value)
                  setAttackSteps(attackSteps.map(s => ({ ...s, criticalValue: value })))
                }}
            >
              <option value={2}>Crítico en 2+</option>
              <option value={3}>Crítico en 3+</option>
              <option value={4}>Crítico en 4+</option>
              <option value={5}>Crítico en 5+</option>
              <option value={6}>Crítico en 6+</option>
            </select>
          </h2>

          <StepList
              steps={attackSteps}
              minSteps={2}
              maxSteps={2}
              labels={['Impactar', 'Herir']}
              firstNumber={1}
              range="attack"
              stepOptions={[
                { showExtraOnSix: true, showLethalOnSix: true, showRerollOnes: true, showRerollAll: true },
                { showRerollOnes: true, showRerollAll: true, showDevastating: true },
              ]}
              onChange={setAttackSteps}
          />

          <h2>Defensor</h2>

          <section aria-label="Defensor">
            <StepList
                steps={defenceSteps}
                minSteps={1}
                maxSteps={2}
                labels={['Salvación', 'FNP']}
                firstNumber={3}
                range="defence"
                addLabel="Añadir FNP"
                newStep={NEW_FNP}
                onChange={setDefenceSteps}
            />
          </section>
        </main>

        <aside className="results-panel">
          <div className="result-primary">
            <p className="result-label">Miniaturas muertas</p>
            <div className="result-value" aria-label="Miniaturas muertas">
              {showModelsKilled && N > 0 ? (
                <>
                  {formatEs(modelsKilled)}
                  <span className="result-total"> / {N}</span>
                </>
              ) : (
                <span style={{ fontSize: '0.4em', color: 'var(--text)' }}>—</span>
              )}
            </div>
            {showModelsKilled && N > 0 && modelsKilled > N && (
              <span className="overkill-badge">
                Overkill: +{formatEs(modelsKilled - N)}
              </span>
            )}
          </div>

          <div className="result-separator" />

          <div className="result-secondary">
            <p className="result-label">Daño</p>
            <output className="result-value" role="status">{formatEs(damagePassing)}</output>
          </div>
        </aside>
      </div>
  )
}

export default App
