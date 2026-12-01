import { serveShareLink } from '../../services/accounting/share-links'

// Public signed link to a document's PDF: /d/<token> (accounting-invoicing OR-7). No cookie; the token is the credential.
export default serveShareLink
