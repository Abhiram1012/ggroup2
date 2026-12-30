import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api, resolveAssetUrl } from './api'
import type { SettingsMap } from './types'

export const DEFAULT_SETTINGS: SettingsMap = {
  'brand.name': 'group2.in',
  'brand.tagline': 'Your Group 2 preparation, one step ahead.',
  'brand.heroTitle': 'Prepare with purpose. Rise with every attempt.',
  'brand.heroSubtitle':
    'Full-length APPSC Group 2 practice, clear score breakdowns and explanations in English and Telugu.',
  'brand.logoUrl': '',
  'brand.logoDarkUrl': '',
  'brand.faviconUrl': '/favicon.svg',
  'brand.supportEmail': 'support@group2.in',
  'brand.supportPhone': '+91 90000 00000',
  'pricing.defaultPrice': '500',
  'pricing.defaultAccessDays': '180',
  'pricing.currency': 'INR',
  'leaderboard.enabled': 'true',
  'ai.tutorEnabled': 'true',
  'maintenance.enabled': 'false',
  'maintenance.message': 'We are making a few improvements. Please check back shortly.',
}

interface BrandingContextValue {
  settings: SettingsMap
  name: string
  tagline: string
  setting: (key: string, fallback?: string) => string
  refresh: () => void
}

const BrandingContext = createContext<BrandingContextValue | null>(null)

export function BrandingProvider({ children }: { children: ReactNode }) {
  const query = useQuery({
    queryKey: ['public-settings'],
    queryFn: async () => (await api.get<SettingsMap>('/public/settings')).data,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  })

  const settings = useMemo(() => ({ ...DEFAULT_SETTINGS, ...(query.data || {}) }), [query.data])
  const name = settings['brand.name'] || 'group2.in'

  useEffect(() => {
    document.title = `${name} — Group 2 Exam Preparation`
    const favicon = settings['brand.faviconUrl']
    if (favicon) {
      let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
      if (!link) {
        link = document.createElement('link')
        link.rel = 'icon'
        document.head.appendChild(link)
      }
      link.href = resolveAssetUrl(favicon)
    }
  }, [name, settings])

  const value: BrandingContextValue = {
    settings,
    name,
    tagline: settings['brand.tagline'] || '',
    setting: (key, fallback = '') => settings[key] ?? fallback,
    refresh: () => {
      void query.refetch()
    },
  }

  return <BrandingContext.Provider value={value}>{children}</BrandingContext.Provider>
}

export function useBranding() {
  const ctx = useContext(BrandingContext)
  if (!ctx) throw new Error('useBranding must be used inside BrandingProvider')
  return ctx
}
