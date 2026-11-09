import { getAuth } from '../../services/auth'

// Better Auth endpoints (sign-in, sign-out, session). Sign-up is disabled in the auth config.
export default defineEventHandler(event => getAuth().handler(toWebRequest(event)))
