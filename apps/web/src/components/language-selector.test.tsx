import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { i18n } from '../i18n'
import { LanguageSelector } from './language-selector'

beforeEach(async () => {
  localStorage.clear()
  await i18n.changeLanguage('pt-BR')
})

afterEach(() => {
  cleanup()
})

it('updates the selected language abbreviation across expanded and collapsed sidebar states', async () => {
  const user = userEvent.setup()

  const { rerender } = render(<LanguageSelector variant="sidebar" collapsed={false} />)
  const trigger = screen.getByRole('button', { name: i18n.t('common.languageSelector') })

  expect(within(trigger).getByText('PT')).toBeDefined()

  rerender(<LanguageSelector variant="sidebar" collapsed />)

  expect(within(trigger).getByText('PT')).toBeDefined()
  expect(trigger.getAttribute('title')).toBe(i18n.t('common.languageSelector'))

  await user.click(trigger)
  await user.click(screen.getByRole('menuitemradio', { name: 'English' }))

  expect(within(trigger).getByText('EN')).toBeDefined()
  expect(within(trigger).queryByText('PT')).toBeNull()

  rerender(<LanguageSelector variant="sidebar" collapsed={false} />)

  expect(within(trigger).getByText('EN')).toBeDefined()
  expect(within(trigger).queryByText('PT')).toBeNull()
  expect(trigger.getAttribute('title')).toBeNull()
})
