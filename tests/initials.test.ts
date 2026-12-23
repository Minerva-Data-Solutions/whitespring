import { expect, it } from 'vitest'
import { initials } from '../app/utils/initials'

it('takes the first letter of the name and of the surname, without the words between them', () => {
  expect(['Laia Serra Vidal', 'Joana de la Font', 'Joan d\'Arc', 'Àlex Òdena', 'Oriol', 'marta puig', '  '].map(initials)).toEqual(['LS', 'JF', 'JA', 'ÀÒ', 'O', 'MP', ''])
})
