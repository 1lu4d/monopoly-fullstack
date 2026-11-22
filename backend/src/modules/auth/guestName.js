import { randomInt } from 'node:crypto'

// "guest" + 6 random digits, e.g. guest591237 (no leading zero).
export const generateGuestName = () => `guest${randomInt(100000, 1000000)}`
