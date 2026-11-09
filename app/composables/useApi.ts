// $fetch with cookies forwarded during SSR, plus i18n error messages from the API error code.
export function useApi() {
  return useRequestFetch()
}

export function errorCode(e: unknown): string {
  const err = e as { data?: { data?: { code?: string }, statusMessage?: string }, statusCode?: number }
  return err?.data?.data?.code ?? err?.data?.statusMessage ?? (err?.statusCode === 401 ? 'unauthenticated' : 'generic')
}

export function useErrorMessage() {
  const { t, te } = useI18n()
  return (e: unknown) => {
    const code = errorCode(e)
    return te(`errors.${code}`) ? t(`errors.${code}`) : t('errors.generic')
  }
}
