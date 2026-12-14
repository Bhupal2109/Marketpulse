import bcrypt from 'bcrypt';

const SALT_ROUNDS = 12;
const BCRYPT_HASH_PATTERN = /^\$2[aby]\$(0[4-9]|[12]\d|3[01])\$[./A-Za-z0-9]{53}$/;
const MAX_PASSWORD_BYTES = 72;

function requireNonEmptyString(value, name) {
  if (typeof value !== 'string' || value.length === 0) {
    throw new TypeError(`${name} must be a non-empty string.`);
  }
}

function requireBcryptPasswordLength(password, name) {
  if (Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES) {
    throw new RangeError(`${name} must be no more than ${MAX_PASSWORD_BYTES} UTF-8 bytes for bcrypt.`);
  }
}

export async function hashPassword(password) {
  requireNonEmptyString(password, 'Password');
  requireBcryptPasswordLength(password, 'Password');
  return bcrypt.hash(password, SALT_ROUNDS);
}

export async function comparePassword(plainPassword, hashedPassword) {
  requireNonEmptyString(plainPassword, 'Plain password');
  requireBcryptPasswordLength(plainPassword, 'Plain password');
  requireNonEmptyString(hashedPassword, 'Hashed password');

  if (!BCRYPT_HASH_PATTERN.test(hashedPassword)) {
    throw new TypeError('Hashed password must be a valid bcrypt hash.');
  }

  return bcrypt.compare(plainPassword, hashedPassword);
}
