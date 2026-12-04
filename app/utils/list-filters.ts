// The filters of the accounting lists that a link can carry in the address (accounting-treasury refactor): defined once,
// so the list (which reads them, `useAddressFilters`) and its page (which takes them out of the address afterwards,
// `usePageTab`) never disagree. Every value is a string; empty means «any».

/** Vendes › Factures. `paymentStatus` takes one state or `unpaid,partial` («Pendents»); `status`, `issued,cancelled`. */
export const invoiceFilters = () => ({ clientId: '', legalEntityId: '', status: '', paymentStatus: '', from: '', to: '', q: '' })

/** Despeses › Despeses. */
export const expenseFilters = () => ({
  legalEntityId: '', supplierId: '', categoryId: '', projectId: '', payment: '', status: '', needsReview: '', noReceipt: '',
  incomplete: '', includeArchived: '', from: '', to: '', q: '',
})
