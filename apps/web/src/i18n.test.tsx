import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook } from '@testing-library/react'

beforeEach(() => {
  vi.resetModules()
  localStorage.clear()
  document.documentElement.lang = ''
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function browserLanguages(...languages: string[]) {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(languages)
  vi.spyOn(navigator, 'language', 'get').mockReturnValue(languages[0])
}

it('prefers the explicitly saved language over the browser without overwriting it', async () => {
  localStorage.setItem('nexo.language', 'pt-BR')
  browserLanguages('en')
  const { i18n } = await import('./i18n')

  expect(i18n.resolvedLanguage).toBe('pt-BR')
  expect(document.documentElement.lang).toBe('pt-BR')
  expect(localStorage.getItem('nexo.language')).toBe('pt-BR')
})

it.each([
  { languages: ['en'], expected: 'en' },
  { languages: ['en-US'], expected: 'en' },
  { languages: ['en-GB', 'pt-BR'], expected: 'en' },
  { languages: ['fr-FR', 'en-US'], expected: 'en' },
  { languages: ['pt-BR'], expected: 'pt-BR' },
  { languages: ['pt-PT', 'en'], expected: 'pt-BR' },
  { languages: ['fr-FR'], expected: 'pt-BR' },
])('detects $languages as $expected without persisting automatic detection', async ({ languages, expected }) => {
  browserLanguages(...languages)
  const { i18n } = await import('./i18n')

  expect(i18n.resolvedLanguage).toBe(expected)
  expect(document.documentElement.lang).toBe(expected)
  expect(localStorage.getItem('nexo.language')).toBeNull()
})

it('persists only explicit changes and keeps React translations and html lang synchronized', async () => {
  browserLanguages('pt-BR')
  const { i18n, changeLanguage } = await import('./i18n')
  const { useTranslation } = await import('react-i18next')
  const { result } = renderHook(() => useTranslation())
  expect(result.current.t('common.loading')).toBe('Carregando...')

  await act(async () => { await changeLanguage('en') })
  expect(localStorage.getItem('nexo.language')).toBe('en')
  expect(document.documentElement.lang).toBe('en')
  expect(result.current.t('common.loading')).toBe('Loading...')

  await act(async () => { await i18n.changeLanguage('pt-BR') })
  expect(document.documentElement.lang).toBe('pt-BR')
  expect(localStorage.getItem('nexo.language')).toBe('en')
})
