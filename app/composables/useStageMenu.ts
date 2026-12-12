// «Mou a» / «Canvia l'etapa» (visual-redesign OR-11/12): the six stages as menu items, the current one checked; Lost,
// set apart, says it asks for a reason first.
export function useStageMenu() {
  const { t } = useI18n()
  return (current: string) => CLIENT_STAGES.map(s => ({ key: s, label: s === 'lost' ? t('crm.lostEllipsis') : t(`pipeline.stage.${s}`), checked: s === current, separated: s === 'lost' }))
}
