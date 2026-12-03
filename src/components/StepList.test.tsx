import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { StepList } from './StepList'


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