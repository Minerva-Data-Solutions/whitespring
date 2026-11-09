import './env'
import { afterAll } from 'vitest'
import { closeDb } from '../server/database'

afterAll(async () => {
  await closeDb()
})
