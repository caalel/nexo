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

it.each([false, true])('updates the selected language abbreviation in the sidebar (collapsed: %s)', async (collapsed) => {
  const user = userEvent.setup()

  render(<LanguageSelector variant="sidebar" collapsed={collapsed} />)
  const trigger = screen.getByRole('button', { name: i18n.t('common.languageSelector') })

  expect(within(trigger).getByText('PT')).toBeDefined()

  await user.click(trigger)
  await user.click(screen.getByRole('menuitemradio', { name: 'English' }))

  expect(within(trigger).getByText('EN')).toBeDefined()
  expect(within(trigger).queryByText('PT')).toBeNull()
})
