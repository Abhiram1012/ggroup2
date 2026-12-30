import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

export type Language = 'en' | 'te'

interface LanguageContextValue {
  language: Language
  setLanguage: (lang: Language) => void
  toggleLanguage: () => void
  /** Returns the Telugu text when Telugu is selected, otherwise the English text. */
  t: (en: string, te: string) => string
}

const LanguageContext = createContext<LanguageContextValue | null>(null)
const STORAGE_KEY = 'group2-language'

function initialLanguage(): Language {
  if (typeof document !== 'undefined' && document.documentElement.dataset.lang === 'te') return 'te'
  if (typeof window !== 'undefined') {
    try {
      if (window.localStorage.getItem(STORAGE_KEY) === 'te') return 'te'
    } catch {
      // ignore storage failures
    }
  }
  return 'en'
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(initialLanguage)

  const apply = (next: Language) => {
    document.documentElement.dataset.lang = next
    document.documentElement.lang = next === 'te' ? 'te' : 'en'
  }

  useEffect(() => {
    apply(language)
  }, [language])

  const setLanguage = (next: Language) => {
    setLanguageState(next)
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // ignore storage failures
    }
    apply(next)
  }

  return (
    <LanguageContext.Provider
      value={{
        language,
        setLanguage,
        toggleLanguage: () => setLanguage(language === 'te' ? 'en' : 'te'),
        t: (en, te) => (language === 'te' ? te : en),
      }}
    >
      {children}
    </LanguageContext.Provider>
  )
}

export function useLanguage() {
  const ctx = useContext(LanguageContext)
  if (!ctx) throw new Error('useLanguage must be used inside LanguageProvider')
  return ctx
}
