// «Coses ben fetes» (well-done, v0.49.0): what the server and the app must agree on.
/** A strip of paper: short on purpose. */
export const CARD_MAX_LENGTH = 280

/** Where the person who has a card puts it: on their tree for others to see, only for them, or nowhere. */
export const CARD_PLACES = ['tree', 'mine', 'none'] as const
export type CardPlace = typeof CARD_PLACES[number]

export const CARD_BOXES = ['pending', 'collection', 'written'] as const
export type CardBox = typeof CARD_BOXES[number]
