import bcrypt from 'bcryptjs'
import { randomUUID } from 'node:crypto'
import { AppError } from '../../common/errors.js'
import * as usersRepo from '../users/users.repository.js'
import { signToken } from './auth.tokens.js'
import { generateGuestName } from './guestName.js'

const session = (user) => ({
  token: signToken(user),
  user: { id: user.id, name: user.name, guest: !!user.guest }
})

export async function register({ username, password }) {
  if (await usersRepo.findByUsername(username))
    throw new AppError(409, 'USERNAME_TAKEN')
  const u = await usersRepo.create({
    username,
    passwordHash: await bcrypt.hash(password, 10)
  })
  return session({ id: u.id, name: u.username })
}

export async function login({ username, password }) {
  const u = await usersRepo.findByUsername(username)
  if (!u || !(await bcrypt.compare(password, u.password_hash)))
    throw new AppError(401, 'BAD_CREDENTIALS')
  return session({ id: u.id, name: u.username })
}

// Guests are not stored in Postgres: identity lives only in the signed token.
export const guestLogin = () =>
  session({ id: `g_${randomUUID()}`, name: generateGuestName(), guest: true })
