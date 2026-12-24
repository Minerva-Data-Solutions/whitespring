/** The first `max` units of `text`, never half of a character. */
export function cutText(text: string, max: number) {
  const cut = text.slice(0, max)
  return /[\uD800-\uDBFF]$/.test(cut) ? cut.slice(0, -1) : cut
}
