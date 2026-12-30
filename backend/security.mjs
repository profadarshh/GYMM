import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'

export function hashPassword(value) {
  const salt = randomBytes(16).toString('hex')
  return `scrypt:${salt}:${scryptSync(String(value), salt, 64).toString('hex')}`
}

export function verifyPassword(value, stored) {
  if (typeof stored !== 'string' || typeof value !== 'string' || value.length > 200) return false
  let actual
  let expected
  if (stored.startsWith('scrypt:')) {
    const [, salt, digest] = stored.split(':')
    if (!salt || !digest) return false
    actual = scryptSync(String(value), salt, 64)
    expected = Buffer.from(digest, 'hex')
  } else return false
  return expected.length === actual.length && timingSafeEqual(expected, actual)
}

export function publicMember(member) {
  const { passwordHash, temporaryPassword, ...safe } = member
  return safe
}
export const digest = (s) => createHash('sha256').update(s).digest('hex'),
  secret = () => randomBytes(32).toString('hex')
export function check(ok, message = 'Invalid information', status = 400, code = 'VALIDATION_ERROR', details) {
  if (!ok) throw Object.assign(Error(message), { codeHTTP: status, errorCode: code, details })
}
