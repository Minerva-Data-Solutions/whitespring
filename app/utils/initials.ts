/**
 * The initials of a person's name and surname: «Pol Guasch Romero» → «PG»; one letter for a single word. The small words
 * that join them do not count («Joana de la Font», «Joan d'Arc»).
 */
export function initials(name: string) {
  const words = name.trim().split(/\s+/).map(word => word.replace(/^[dl]['’](?=\p{L})/u, ''))
  const capitalised = words.filter(word => /^\p{Lu}/u.test(word))
  return (capitalised.length ? capitalised : words).slice(0, 2).map(word => [...word][0] ?? '').join('').toUpperCase()
}
