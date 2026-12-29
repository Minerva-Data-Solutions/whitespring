import type { HungStrip, Keepsake } from '~/utils/well-done'

/** A card or a note as a strip of the tree, named by its kind, who wrote it and when; never by its text. */
export function useStripLabel() {
  const { t } = useI18n()
  const { day } = useFormat()
  return ({ id, kind, createdAt, card }: Keepsake): HungStrip => ({
    id, kind, label: [t(`wellDone.kinds.${kind}`), card && t('wellDone.from', { name: card.author.name }), day(createdAt)].filter(Boolean).join(', '),
  })
}
