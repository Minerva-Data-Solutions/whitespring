import type { TreeSpecies } from '#shared/utils/work-tree'

export interface Me { id: string, name: string, email: string, role: 'admin' | 'member' | 'client', kind?: 'person' | 'agent', canViewFinance: boolean, canPublish: boolean, canEditOthersTime: boolean, canManageAccounting: boolean, workdayStart?: string | null, /** «Dreceres d'una tecla» (keyboard-first): absent = on. */ singleKeyShortcuts?: boolean, /** «L'arbre de la feina» on Today (work-tree): absent = shown. */ showWorkTree?: boolean, /** Which tree it is (v0.44.0). */ treeSpecies?: TreeSpecies, /** The team sees my tree and its level: absent = yes. */ shareWorkTree?: boolean, /** The card of the day and Friday's recap on Today: absent = shown. */ showWellDone?: boolean, /** My theme (themes): a preset id or a theme uuid; null = the installation's. */ theme?: string | null, /** The theme the app is drawn with (resolved by the server). */ activeTheme?: ActiveTheme }
export interface Settings { companyName: string, brandName: string, logoUrl: string | null, primaryColor: string, currency: string, timezone: string, longSessionMinutes: number, workdayStart?: string, legalText?: string | null, clientFileQuotaBytes?: number, supportEmail?: string | null, appShortName?: string | null, appIconUpdatedAt?: string | null, appVersion?: string, /** Theme for people without their own: a preset id or a shared theme's uuid. */ defaultTheme?: string }

export function useMe() {
  return useState<Me | null>('me', () => null)
}

export function useSettings() {
  return useState<Settings | null>('settings', () => null)
}

/** Installation time zone; every date shown or entered is in it. */
export function useTz() {
  const s = useSettings()
  return computed(() => s.value?.timezone ?? 'Europe/Andorra')
}

export function todayInTz(tz: string) {
  return toZoned(new Date(), tz).date
}
