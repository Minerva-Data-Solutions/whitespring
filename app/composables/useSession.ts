export interface Me { id: string, name: string, email: string, role: 'admin' | 'member' | 'client', kind?: 'person' | 'agent', canViewFinance: boolean, canPublish: boolean, canEditOthersTime: boolean, canManageAccounting: boolean, workdayStart?: string | null, /** «Dreceres d'una tecla» (keyboard-first): absent = on. */ singleKeyShortcuts?: boolean }
export interface Settings { companyName: string, brandName: string, logoUrl: string | null, primaryColor: string, currency: string, timezone: string, longSessionMinutes: number, workdayStart?: string, legalText?: string | null, clientFileQuotaBytes?: number, appShortName?: string | null, appIconUpdatedAt?: string | null, appVersion?: string }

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
