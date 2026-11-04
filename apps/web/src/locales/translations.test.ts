import { expect, it } from 'vitest'
import ptBR from './pt-BR.json'
import en from './en.json'

function keyPaths(value: unknown, prefix = ''): string[] {
  if (value === null || typeof value !== 'object') {
    return []
  }

  return Object.entries(value).flatMap(([key, nested]) => {
    const path = prefix ? `${prefix}.${key}` : key
    return [path, ...keyPaths(nested, path)]
  })
}

it('has identical translation keys in Portuguese and English, including nested properties', () => {
  const portugueseKeys = keyPaths(ptBR)
  const englishKeys = keyPaths(en)

  expect({
    missingInEnglish: portugueseKeys.filter((key) => !englishKeys.includes(key)),
    missingInPortuguese: englishKeys.filter((key) => !portugueseKeys.includes(key)),
  }).toEqual({
    missingInEnglish: [],
    missingInPortuguese: [],
  })
})
