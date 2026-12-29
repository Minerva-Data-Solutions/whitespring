import type { HungStrip, Keepsake } from '~/utils/well-done'

/**
 * Cards and notes as strips of the tree, each named by its kind, who wrote it and when, to the minute; never by its
 * text. Two of the same minute are told apart by a number.
 */
export function useStripLabels() {
  const { t } = useI18n()
  const { when } = useFormat()
  const nameOf = ({ kind, createdAt, card }: Keepsake) => [t(`wellDone.kinds.${kind}`), card && t('wellDone.from', { name: card.author.name }), when(createdAt)].filter(Boolean).join(', ')
  return (keepsakes: Keepsake[]): HungStrip[] => {
    const seen = new Map<string, number>()
    return keepsakes.map((keepsake) => {
      const name = nameOf(keepsake), nth = (seen.get(name) ?? 0) + 1
      seen.set(name, nth)
      return { id: keepsake.id, kind: keepsake.kind, label: nth > 1 ? `${name} (${nth})` : name }
    })
  }
}
