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

function App() {
  const [attacks, setAttacks] = useState(10)
  const [damage, setDamage] = useState(1)
  const [attackSteps, setAttackSteps] = useState<Step[]>(INITIAL_ATTACK)
  // Paso 3 (salvación, siempre) y, opcionalmente, paso 4 (FNP).
  const [defenceSteps, setDefenceSteps] = useState<Step[]>(INITIAL_DEFENCE)
  const [criticalValue, setCriticalValue] = useState(6)
  const [woundsPerModel, setWoundsPerModel] = useState('')
  const [modelCount, setModelCount] = useState('')

  const [save, ...fnp] = defenceSteps
  const preDamageSteps = [...attackSteps, save]
  const expectedUnsaves = resolveSequence(attacks, preDamageSteps)
  const pFailFNP = fnp.length > 0 ? stepProbability(fnp[0]) : 1
  const damagePassing = computeDamagePassing(expectedUnsaves, damage, pFailFNP)
  const W = Number(woundsPerModel)
  const showModelsKilled = W > 0
  const modelsKilled = showModelsKilled
      ? computeModelsKilled(expectedUnsaves, damage, pFailFNP, W)
      : 0
  const N = Number(modelCount) || 0

  return (
      <div className="app-layout">
        <main>
          <h1>OddSmith</h1>

          <div className="inputs">
            <div className="field">
              <label htmlFor="attacks">Ataques</label>
              <input
                  id="attacks"
                  type="number"
                  min={0}
                  value={attacks}
                  onChange={(e) => setAttacks(Number(e.target.value))}
              />
            </div>
            <div className="field">
              <label htmlFor="damage">Daño por herida</label>
              <input
                  id="damage"
                  type="number"
                  min={0}
                  value={damage}
                  onChange={(e) => setDamage(Number(e.target.value))}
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

            <StepList
                title="Atacante"
                steps={attackSteps}
                minSteps={2}
                maxSteps={2}
                labels={['Impactar', 'Herir']}
                editableCountsAs={false}
                criticalValue={criticalValue}
                onCriticalValueChange={(value) => {
                    setCriticalValue(value)
                    setAttackSteps(attackSteps.map(s => ({ ...s, criticalValue: value })))
                }}
                stepOptions={[
                    { showExtraOnSix: true, showLethalOnSix: true, showRerollOnes: true, showRerollAll: true },
                    { showRerollOnes: true, showRerollAll: true, showDevastating: true },
                ]}
                onChange={setAttackSteps}
            />
          <StepList
              title="Defensor"
              steps={defenceSteps}
              minSteps={1}
              maxSteps={2}
              labels={['Salvación', 'FNP']}
              firstNumber={3}
              addLabel="Añadir FNP"
              editableCountsAs={false}
              newStep={NEW_FNP}
              onChange={setDefenceSteps}
          />
        </main>

        <aside className="results-panel">
          <div className="result-card">
            <div className="result-item">
              <span>Daño que pasa</span>
              <output role="status">{formatEs(damagePassing)}</output>
            </div>
            {showModelsKilled && N > 0 && (
            <div className="result-item">
              <span>Miniaturas muertas</span>
              <output>
                {formatEs(modelsKilled)} / {N}
                {modelsKilled > N && (
                  <span className="overkill">
                    Overkill: +{formatEs(modelsKilled - N)}
                  </span>
                )}
              </output>
            </div>
            )}
          </div>
        </aside>
      </div>
  )
}

export default App
