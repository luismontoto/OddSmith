import { useState } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { StepList } from './StepList'
import type { Step } from '../domain/types'


it('reports the whole list with only the edited step changed', async () => {
    const onChange = vi.fn()
    render(
        <StepList
            steps={[
                { threshold: 3, countsAs: 'success' },
                { threshold: 5, countsAs: 'failure' },
            ]}
            onChange={onChange}
        />,
    )

    await userEvent.selectOptions(screen.getAllByLabelText('Umbral')[1], '2')

    expect(onChange).toHaveBeenCalledWith([
        { threshold: 3, countsAs: 'success' },
        { threshold: 2, countsAs: 'failure' },
    ])
})
it('appends a default step when "Añadir paso" is clicked', async () => {
    const onChange = vi.fn()
    render(
        <StepList
            steps={[{ threshold: 3, countsAs: 'success' }]}
            onChange={onChange}
        />,
    )

    await userEvent.click(screen.getByRole('button', { name: 'Añadir paso' }))

    expect(onChange).toHaveBeenCalledWith([
        { threshold: 3, countsAs: 'success' },
        { threshold: 4, countsAs: 'success' },
    ])
})
it('renders one row per step', () => {
    render(
        <StepList
            steps={[
                { threshold: 3, countsAs: 'success' },
                { threshold: 5, countsAs: 'failure' },
            ]}
            onChange={() => {}}
        />,
    )

    expect(screen.getAllByLabelText('Umbral')).toHaveLength(2)
})
it('removes the step whose "Quitar" button is clicked', async () => {
    const onChange = vi.fn()
    render(
        <StepList
            steps={[
                { threshold: 3, countsAs: 'success' },
                { threshold: 5, countsAs: 'failure' },
            ]}
            onChange={onChange}
        />,
    )

    await userEvent.click(screen.getByRole('button', { name: 'Quitar paso 2' }))

    expect(onChange).toHaveBeenCalledWith([{ threshold: 3, countsAs: 'success' }])
})
it('offers the extra-die option when enabled', () => {
    render(
        <StepList
            steps={[
                { threshold: 4, countsAs: 'success' },
                { threshold: 4, countsAs: 'success' },
            ]}
            labels={['Impactar', 'Herir']}
            stepOptions={[{ showExtraOnSix: true }]}
            onChange={() => {}}
        />,
    )

    expect(screen.getByLabelText('Sostenidos')).toBeInTheDocument()
})
it('offers lethal hits when enabled', () => {
    render(
        <StepList
            steps={[
                { threshold: 4, countsAs: 'success' },
                { threshold: 4, countsAs: 'success' },
            ]}
            labels={['Impactar', 'Herir']}
            stepOptions={[{ showLethalOnSix: true }]}
            onChange={() => {}}
        />,
    )

    expect(screen.getByLabelText('Letales')).toBeInTheDocument()
})
it('offers reroll ones when enabled', () => {
    render(
        <StepList
            steps={[
                { threshold: 4, countsAs: 'success' },
                { threshold: 4, countsAs: 'success' },
            ]}
            labels={['Impactar', 'Herir']}
            stepOptions={[{ showRerollOnes: true }]}
            onChange={() => {}}
        />,
    )

    expect(screen.getByLabelText('Repetir 1s')).toBeInTheDocument()
})
it('offers reroll all when enabled', () => {
    render(
        <StepList
            steps={[
                { threshold: 4, countsAs: 'success' },
                { threshold: 4, countsAs: 'success' },
            ]}
            labels={['Impactar', 'Herir']}
            stepOptions={[{ showRerollAll: true }]}
            onChange={() => {}}
        />,
    )

    expect(screen.getByLabelText('Repetir todo')).toBeInTheDocument()
})
it('offers options for different steps independently', () => {
    render(
        <StepList
            steps={[
                { threshold: 4, countsAs: 'success' },
                { threshold: 4, countsAs: 'success' },
            ]}
            labels={['Impactar', 'Herir']}
            stepOptions={[
                { showRerollOnes: true, showRerollAll: true },
                { showRerollOnes: true, showRerollAll: true },
            ]}
            onChange={() => {}}
        />,
    )

    // Should have 2 checkboxes for each option (one per step)
    expect(screen.getAllByLabelText('Repetir 1s')).toHaveLength(2)
    expect(screen.getAllByLabelText('Repetir todo')).toHaveLength(2)
})

// Regression: reroll options must be deselectable (they were radio buttons,
// which cannot be unchecked once selected).
function ControlledReroll({ initial }: { initial: Partial<Step> }) {
    const [steps, setSteps] = useState<Step[]>([
        { threshold: 4, countsAs: 'success', ...initial },
    ])
    return (
        <StepList
            steps={steps}
            labels={['Impactar']}
            stepOptions={[{ showRerollOnes: true, showRerollAll: true }]}
            onChange={setSteps}
        />
    )
}

it('lets the user deselect "Repetir 1s"', async () => {
    render(<ControlledReroll initial={{ rerollOnes: true }} />)
    const box = screen.getByLabelText('Repetir 1s')
    expect(box).toBeChecked()

    await userEvent.click(box)
    expect(box).not.toBeChecked()
})

it('lets the user deselect "Repetir todo"', async () => {
    render(<ControlledReroll initial={{ rerollAll: true }} />)
    const box = screen.getByLabelText('Repetir todo')
    expect(box).toBeChecked()

    await userEvent.click(box)
    expect(box).not.toBeChecked()
})

it('reports rerollOnes=false when "Repetir 1s" is unchecked', async () => {
    const onChange = vi.fn()
    render(
        <StepList
            steps={[{ threshold: 4, countsAs: 'success', rerollOnes: true }]}
            stepOptions={[{ showRerollOnes: true, showRerollAll: true }]}
            onChange={onChange}
        />,
    )

    await userEvent.click(screen.getByLabelText('Repetir 1s'))
    expect(onChange).toHaveBeenCalledWith([
        { threshold: 4, countsAs: 'success', rerollOnes: false },
    ])
})

it('reports rerollAll=false when "Repetir todo" is unchecked', async () => {
    const onChange = vi.fn()
    render(
        <StepList
            steps={[{ threshold: 4, countsAs: 'success', rerollAll: true }]}
            stepOptions={[{ showRerollOnes: true, showRerollAll: true }]}
            onChange={onChange}
        />,
    )

    await userEvent.click(screen.getByLabelText('Repetir todo'))
    expect(onChange).toHaveBeenCalledWith([
        { threshold: 4, countsAs: 'success', rerollAll: false },
    ])
})

it('keeps "Repetir 1s" and "Repetir todo" mutually exclusive', async () => {
    render(<ControlledReroll initial={{}} />)
    const ones = screen.getByLabelText('Repetir 1s')
    const all = screen.getByLabelText('Repetir todo')

    await userEvent.click(ones)
    expect(ones).toBeChecked()
    expect(all).not.toBeChecked()

    await userEvent.click(all)
    expect(all).toBeChecked()
    expect(ones).not.toBeChecked()

    // …and the newly selected one can still be turned off again
    await userEvent.click(all)
    expect(all).not.toBeChecked()
    expect(ones).not.toBeChecked()
})