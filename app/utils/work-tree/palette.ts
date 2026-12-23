// The work tree's own colours (work-tree, v0.44.0): an illustration, so they do not follow the theme beyond light or
// dark. Each species changes only what makes it that species.
import type { TreeSpecies } from '#shared/utils/work-tree'
import type { Vec } from './vector'

export type Scheme = 'light' | 'dark'
type Colours = {
  grass: string, grassEdge: string, pot: string, stone: string, seed: string, sprout: string
  wood: string, woodFoot: string
  crownLow: string, crownHigh: string, goldLow: string, goldHigh: string
  flower: string, pollen: string, fruit: string, today: string
}
export type Palette = Record<keyof Colours, Vec>

const SHARED = { today: '#c0d684', flower: '#fdefea', pollen: '#eebf5a', fruit: '#e58a63', goldLow: '#c2a052', goldHigh: '#ecc970', stone: '#c9c1b4', seed: '#9a6c47' }
const CONE = '#a9805f'
const BLOSSOM = { flower: '#fff4f7', fruit: '#9c3f58' }

const COLOURS: Record<Scheme, { common: Colours, species: Partial<Record<TreeSpecies, Partial<Colours>>> }> = {
  light: {
    common: { ...SHARED, sprout: '#6d9c58', grass: '#abc096', grassEdge: '#93a981', wood: '#94796a', woodFoot: '#806658', crownLow: '#6b9475', crownHigh: '#a3c78a', pot: '#5d668a' },
    species: {
      fir: { crownLow: '#527a6b', crownHigh: '#86ad8d', fruit: CONE },
      pine: { crownLow: '#5c8568', crownHigh: '#94b97c', wood: '#9c7b69', woodFoot: '#846454', fruit: CONE },
      cherry: { ...BLOSSOM, crownLow: '#bd86a6', crownHigh: '#efc8da', wood: '#7f665e', woodFoot: '#69534d', goldLow: '#c98a5e', goldHigh: '#f0c48a' },
    },
  },
  dark: {
    common: { ...SHARED, sprout: '#9cc083', grass: '#8aa178', grassEdge: '#708764', wood: '#8d7466', woodFoot: '#745d52', crownLow: '#5a8367', crownHigh: '#92b47b', pot: '#6a74a0' },
    species: {
      fir: { crownLow: '#466c60', crownHigh: '#7aa184', fruit: CONE },
      pine: { crownLow: '#4d755b', crownHigh: '#86ab72', wood: '#b8937d', woodFoot: '#a07d69', fruit: CONE },
      cherry: { ...BLOSSOM, crownLow: '#a97795', crownHigh: '#e0b6ca', wood: '#846c64', woodFoot: '#6d5852', goldLow: '#bd8158', goldHigh: '#e4b780' },
    },
  },
}

const rgb = (hex: string): Vec => [1, 3, 5].map(i => Number.parseInt(hex.slice(i, i + 2), 16) / 255) as Vec

export function paletteFor(species: TreeSpecies, scheme: Scheme): Palette {
  const { common, species: own } = COLOURS[scheme]
  return Object.fromEntries(Object.entries({ ...common, ...own[species] }).map(([name, hex]) => [name, rgb(hex)])) as Palette
}

/** Light or dark, from the colour actually behind an element, so any theme (also one of my own) gets the right one. */
export function schemeBehind(el: HTMLElement): Scheme {
  let colour = ''
  for (let node: HTMLElement | null = el; node && !colour; node = node.parentElement) {
    const background = getComputedStyle(node).backgroundColor
    if (background !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(background)) colour = background
  }
  const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  if (!colour || !probe) return 'light'
  probe.fillStyle = colour
  probe.fillRect(0, 0, 1, 1)
  const [r, g, b] = probe.getImageData(0, 0, 1, 1).data
  return (0.2126 * r! + 0.7152 * g! + 0.0722 * b!) / 255 < 0.45 ? 'dark' : 'light'
}
