import { createInstance } from 'i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import { initReactI18next } from 'react-i18next'
import ptBR from './locales/pt-BR.json'
import en from './locales/en.json'

export type Language = 'pt-BR' | 'en'
const languageStorageKey = 'nexo.language'

declare module 'i18next' {
  interface CustomTypeOptions {
    resources: { translation: typeof ptBR }
  }
}

export const i18n = createInstance()

i18n.on('languageChanged', () => {
  document.documentElement.lang = i18n.resolvedLanguage ?? 'pt-BR'
})

void i18n.use(LanguageDetector).use(initReactI18next).init({
  initAsync: false,
  supportedLngs: ['pt-BR', 'en'],
  fallbackLng: 'pt-BR',
  resources: {
    'pt-BR': { translation: ptBR },
    'en': { translation: en },
  },
  detection: {
    order: ['localStorage', 'navigator'],
    lookupLocalStorage: languageStorageKey,
    caches: [],
    // Normalize regions before matching to preserve browser preference order.
    convertDetectedLanguage: (language) => {
      const baseLanguage = language.split('-')[0].toLowerCase()
      if (baseLanguage === 'en') {
        return 'en'
      }
      if (baseLanguage === 'pt') {
        return 'pt-BR'
      }
      return language
    },
  },
  interpolation: { escapeValue: false },
})

export async function changeLanguage(language: Language): Promise<void> {
  await i18n.changeLanguage(language)
  localStorage.setItem(languageStorageKey, language)
}
