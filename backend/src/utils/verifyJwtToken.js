import jwt from 'jsonwebtoken';

export function verifyJwtToken(token, secret) {
  if (!secret) {
    const error = new Error('JWT secret is not configured.');
    error.code = 'JWT_SECRET_MISSING';
    throw error;
  }

  return jwt.verify(token, secret);
}
