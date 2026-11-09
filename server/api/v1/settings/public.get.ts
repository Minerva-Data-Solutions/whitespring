import { getPublicSettings } from '../../../services/settings'

export default defineEventHandler(() => getPublicSettings())
