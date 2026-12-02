import { serveUploadPage } from '../../services/accounting/upload-links'

// Public one-time upload page: /u/<token> (accounting-invoicing OR-10). No cookie, no app bundle; the token is the credential.
export default serveUploadPage
