import ca from '../../i18n/locales/ca.json'

/**
 * The one-line text of a notification outside the app (email, push): the bell's sentence for that kind with the
 * resource's name. Never content: a title can be seen on a lock screen.
 */
export const notificationHeadline = (kind: string, title: string) => (ca.notify as unknown as Record<string, string>)[kind]!.replace('{title}', title)
