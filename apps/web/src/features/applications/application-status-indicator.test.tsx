import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it } from 'vitest'
import { i18n } from '../../i18n'
import { ApplicationStatusIndicator } from './application-status-indicator'

const statuses = [
  ['AWAITING_RESPONSE', 'Aguardando retorno', 'Awaiting response'],
  ['IN_PROGRESS', 'Em seleção', 'In selection'],
  ['OFFER_RECEIVED', 'Proposta recebida', 'Offer received'],
  ['HIRED', 'Contratado', 'Hired'],
  ['REJECTED', 'Rejeitada', 'Rejected'],
  ['WITHDRAWN', 'Desistência', 'Withdrawn'],
  ['NO_RESPONSE', 'Sem retorno', 'No response'],
] as const

afterEach(async () => {
  cleanup()
  await i18n.changeLanguage('pt-BR')
})

it.each(statuses)('displays %s as localized information in both languages', async (status, portuguese, english) => {
  await i18n.changeLanguage('pt-BR')
  const { container } = render(<ApplicationStatusIndicator status={status} />)

  expect(screen.getByText(portuguese)).toBeDefined()
  const marker = container.querySelector('[aria-hidden]')
  expect(marker?.getAttribute('aria-hidden')).toBe('true')
  expect(screen.queryByRole('button')).toBeNull()
  expect(screen.queryByRole('combobox')).toBeNull()

  await act(async () => { await i18n.changeLanguage('en') })

  expect(screen.getByText(english)).toBeDefined()
  expect(screen.queryByRole('button')).toBeNull()
  expect(screen.queryByRole('combobox')).toBeNull()
})

it('does not add a keyboard stop', async () => {
  const user = userEvent.setup()
  render(
    <>
      <ApplicationStatusIndicator status="IN_PROGRESS" />
      <button type="button">Continue</button>
    </>,
  )

  await user.tab()

  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Continue' }))
})
