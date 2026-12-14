import User from '../models/User.js';
import { ApplicationError } from '../utils/applicationError.js';

const supportedRoles = new Set(User.schema.path('role').enumValues);

export function authorizeRoles(...allowedRoles) {
  if (allowedRoles.length === 0) {
    throw new TypeError('authorizeRoles requires at least one allowed role.');
  }

  if (allowedRoles.some(role => !supportedRoles.has(role))) {
    throw new TypeError('authorizeRoles received an unsupported role.');
  }

  return function roleAuthorization(request, response, next) {
    if (!request.user) {
      return next(new ApplicationError('Authentication is required.', 401));
    }

    if (!allowedRoles.includes(request.user.role)) {
      return next(new ApplicationError('You do not have permission to access this resource.', 403));
    }

    return next();
  };
}
