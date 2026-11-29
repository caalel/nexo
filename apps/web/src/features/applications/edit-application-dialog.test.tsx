import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { i18n } from '../../i18n'
import type { Application } from './applications-api'
import { EditApplicationDialog } from './edit-application-dialog'

const fetch = vi.fn<typeof globalThis.fetch>()
const application: Application = {
  resumeId: null,
  id: 'application-1', title: 'Backend engineer', company: 'Nexo Labs',
  url: 'https://example.com/jobs/1', appliedAt: '2020-03-01',
  timeZone: 'America/Los_Angeles', status: 'IN_PROGRESS',
  createdAt: '2026-01-02T01:00:00.000Z', updatedAt: '2026-01-02T01:00:00.000Z',
}

beforeEach(() => {
  fetch.mockReset()
  vi.stubGlobal('fetch', fetch)
  HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) { this.open = true })
  HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) { this.open = false })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal')
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'close')
})

it.each([
  ['pt-BR', '', 'O fuso horário desta candidatura é inválido. Não foi possível salvar as alterações.'],
  ['pt-BR', 'Invalid/Zone', 'O fuso horário desta candidatura é inválido. Não foi possível salvar as alterações.'],
  ['en', '+03:00', "This application's time zone is invalid. Your changes could not be saved."],
] as const)('shows a form error for an invalid stored zone in %s (%s) and preserves the draft', async (language, timeZone, message) => {
  await i18n.changeLanguage(language)
  const onEdited = vi.fn()
  const onClose = vi.fn()
  const user = userEvent.setup()
  render(<EditApplicationDialog application={{ ...application, timeZone }} onClose={onClose} onEdited={onEdited} />)
  const title = screen.getByLabelText<HTMLInputElement>(i18n.t('applications.title'))
  fireEvent.change(title, { target: { value: 'Edited draft' } })

  await user.click(screen.getByRole('button', { name: i18n.t('applicationDetails.saveChanges') }))

  expect(screen.getByRole('alert').textContent).toBe(message)
  expect(title.value).toBe('Edited draft')
  expect(screen.getByLabelText<HTMLInputElement>(i18n.t('applications.company')).value).toBe(application.company)
  expect(screen.getByLabelText<HTMLInputElement>(i18n.t('applications.url')).value).toBe(application.url)
  expect(screen.getByLabelText<HTMLInputElement>(i18n.t('applications.appliedAt')).value).toBe(application.appliedAt)
  expect(screen.queryByRole('combobox')).toBeNull()
  expect(screen.getByRole('dialog')).toBeDefined()
  expect(fetch).not.toHaveBeenCalled()
  expect(onEdited).not.toHaveBeenCalled()
  expect(onClose).not.toHaveBeenCalled()
})
