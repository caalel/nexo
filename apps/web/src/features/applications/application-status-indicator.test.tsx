import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { i18n } from '../../i18n'
import { ApplicationStatusIndicator } from './application-status-indicator'
import type { Application, ApplicationStatus } from './applications-api'

function indicator(status: ApplicationStatus) {
  const application: Application = {
    resumeId: null,
    id: 'one', title: 'Role', company: null, url: null, appliedAt: '2020-01-01',
    timeZone: 'UTC', status, createdAt: '2020-01-01T00:00:00Z', updatedAt: '2020-01-01T00:00:00Z',
  }
  return <ApplicationStatusIndicator application={application} onChanged={vi.fn()} unavailable={false} beginOperation={vi.fn(() => true)} endOperation={vi.fn()} />
}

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

it.each(statuses)('displays %s as a localized control in both languages', async (status, portuguese, english) => {
  await i18n.changeLanguage('pt-BR')
  const { container } = render(indicator(status))

  expect(screen.getByText(portuguese)).toBeDefined()
  const marker = container.querySelector('[aria-hidden]')
  expect(marker?.getAttribute('aria-hidden')).toBe('true')
  expect(screen.getByRole('button').getAttribute('aria-haspopup')).toBe('menu')
  expect(screen.queryByRole('combobox')).toBeNull()

  await act(async () => { await i18n.changeLanguage('en') })

  expect(screen.getByText(english)).toBeDefined()
  expect(screen.getByRole('button').getAttribute('aria-expanded')).toBe('false')
  expect(screen.queryByRole('combobox')).toBeNull()
})

it('allows keyboard focus on the status control', async () => {
  const user = userEvent.setup()
  render(
    <>
      {indicator('IN_PROGRESS')}
      <button type="button">Continue</button>
    </>,
  )

  await user.tab()

  expect(document.activeElement).toBe(screen.getByRole('button', { name: i18n.t('applicationDetails.selectStatus', { status: i18n.t('applications.statuses.IN_PROGRESS') }) }))
})
