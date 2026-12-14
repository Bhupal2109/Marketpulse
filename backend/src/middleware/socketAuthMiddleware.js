import mongoose from 'mongoose';
import User from '../models/User.js';
import { verifyJwtToken } from '../utils/verifyJwtToken.js';

export default async function socketAuthMiddleware(socket, next) {
  const token = socket.handshake.auth?.token;
  if (typeof token !== 'string' || !token.trim() || token !== token.trim() || /\s/.test(token)) {
    return next(new Error('Authentication token is missing or invalid.'));
  }

  try {
    const claims = verifyJwtToken(token, process.env.JWT_SECRET);
    if (!claims || typeof claims !== 'object' || Array.isArray(claims)
        || !mongoose.isObjectIdOrHexString(claims.sub)) {
      return next(new Error('Authentication token is missing or invalid.'));
    }

    const user = await User.findById(claims.sub).select('_id role +tokenVersion');
    const tokenVersion = claims.tokenVersion ?? 0;
    const currentTokenVersion = user?.tokenVersion ?? 0;
    if (!user || claims.role !== user.role
        || !Number.isSafeInteger(tokenVersion)
        || !Number.isSafeInteger(currentTokenVersion)
        || tokenVersion !== currentTokenVersion) {
      return next(new Error('Authentication token is missing or invalid.'));
    }

    socket.data.user = { sub: user._id.toString() };
    return next();
  } catch {
    return next(new Error('Authentication token is missing or invalid.'));
  }
}
