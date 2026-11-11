// v0.8.1: a new installation starts with the Minerva slate as its action colour (the initial migration said blue).
import { beforeEach, expect, it } from 'vitest'
import { getPublicSettings } from '../server/services/settings'
import { resetDb } from './helpers'

beforeEach(resetDb)

it('the default primary colour is the slate the theme is designed around', async () => {
  expect((await getPublicSettings()).primaryColor).toBe('#4d5575')
})
