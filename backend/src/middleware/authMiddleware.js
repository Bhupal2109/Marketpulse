import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import User from '../models/User.js';
import { ApplicationError } from '../utils/applicationError.js';
import { verifyJwtToken } from '../utils/verifyJwtToken.js';

const unauthorized = (next) => next(new ApplicationError(
  'Authentication token is missing or invalid.',
  401,
));

export default async function authMiddleware(request, _response, next) {
  const authorization = request.get('Authorization');

  if (!authorization) {
    return unauthorized(next);
  }

  const [scheme, token, ...extraParts] = authorization.trim().split(/\s+/);
  if (scheme?.toLowerCase() !== 'bearer' || !token || extraParts.length > 0) {
    return unauthorized(next);
  }

  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret) {
    return next(new ApplicationError('An unexpected authentication error occurred.', 500));
  }

  try {
    const claims = verifyJwtToken(token, jwtSecret);

    if (!claims || typeof claims !== 'object' || Array.isArray(claims)
        || !mongoose.isObjectIdOrHexString(claims.sub)) {
      return unauthorized(next);
    }

    const user = await User.findById(claims.sub).select('_id role +tokenVersion');
    const tokenVersion = claims.tokenVersion ?? 0;
    const currentTokenVersion = user?.tokenVersion ?? 0;
    if (!user || claims.role !== user.role
        || !Number.isSafeInteger(tokenVersion)
        || !Number.isSafeInteger(currentTokenVersion)
        || tokenVersion !== currentTokenVersion) {
      return unauthorized(next);
    }

    request.user = {
      ...claims,
      sub: user._id.toString(),
      role: user.role,
      tokenVersion: currentTokenVersion,
    };
    return next();
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      return next(error);
    }

    return next(new ApplicationError(
      'An unexpected authentication error occurred.',
      500,
      error,
    ));
  }
}
