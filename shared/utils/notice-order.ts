/**
 * How a list of notices is ordered (v0.36.3): `recent` (the default, newest first) or `unread_first` (the unread ones
 * first, then the read ones, each group newest first). Shared by the contract, the service and the bell's selector.
 */
export const NOTICE_ORDERS = ['recent', 'unread_first'] as const
export type NoticeOrder = typeof NOTICE_ORDERS[number]
