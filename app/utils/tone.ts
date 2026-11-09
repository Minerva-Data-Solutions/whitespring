/**
 * Colour slots (tone-0…tone-5) for the projects shown together, assigned in a stable order so two projects on screen
 * never share a colour (up to six). Projects the viewer cannot see get the neutral tone.
 */
export function projectTones(projectIds: (string | null | undefined)[]) {
  const ids = [...new Set(projectIds.filter((id): id is string => !!id))].sort()
  const map = new Map(ids.map((id, i) => [id, `tone tone-${i % 6}`]))
  return (id: string | null | undefined) => (id && map.get(id)) || 'tone'
}
