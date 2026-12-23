import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import App from './App'

it('derives the result from the steps, with an optional FNP as step 4', async () => {
  render(<App />)

  expect(screen.getByRole('status')).toHaveTextContent('2,50')
  expect(
      screen.queryByRole('button', { name: 'Añadir paso' }),
  ).not.toBeInTheDocument()

  const defender = screen.getByRole('region', { name: 'Defensor' })
  await userEvent.click(
      within(defender).getByRole('button', { name: 'Añadir FNP' }),
  )

  expect(screen.getByRole('status')).toHaveTextContent('1,67')
  expect(
      screen.queryByRole('button', { name: 'Añadir FNP' }),
  ).not.toBeInTheDocument()
})
it('raises the result when natural 6s on the hit roll generate an extra die', async () => {
  render(<App />)

  expect(screen.getByRole('status')).toHaveTextContent('2,50')

  await userEvent.click(screen.getByLabelText('Sostenidos'))

  expect(screen.getByRole('status')).toHaveTextContent('3,33')
})
it('lets natural 6s on the hit roll wound directly (lethal hits)', async () => {
  render(<App />)
  await userEvent.selectOptions(screen.getAllByLabelText('Umbral')[1], '3')

  expect(screen.getByRole('status')).toHaveTextContent('3,33')

  await userEvent.click(screen.getByLabelText('Letales'))

  expect(screen.getByRole('status')).toHaveTextContent('3,89')
})

it('combines sustained and lethal hits', async () => {
  render(<App />)
  await userEvent.selectOptions(screen.getAllByLabelText('Umbral')[1], '3')

  await userEvent.click(screen.getByLabelText('Sostenidos'))
  await userEvent.click(screen.getByLabelText('Letales'))

  expect(screen.getByRole('status')).toHaveTextContent('5,00')
})
