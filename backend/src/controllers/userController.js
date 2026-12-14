import mongoose from 'mongoose';
import User from '../models/User.js';
import { comparePassword, hashPassword } from '../utils/password.js';
import { ApplicationError, normalizeControllerError } from '../utils/applicationError.js';
import { disconnectUserSockets } from '../services/notificationSocketService.js';

const USER_FIELDS = '_id name email role createdAt updatedAt';

function sendError(response, status, message) {
  return response.status(status).json({
    status: 'error',
    message,
  });
}

function safeUser(user) {
  return {
    _id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function handleDatabaseError(error) {
  return normalizeControllerError(error, {
    duplicateMessage: 'A user with this email already exists.',
    validationMessage: 'User data is invalid.',
    unexpectedMessage: 'An unexpected error occurred while managing users.',
  });
}

function isValidUserId(id) {
  return mongoose.isObjectIdOrHexString(id);
}

export async function getUsers(_request, response) {
  try {
    const users = await User.find().select(USER_FIELDS);
    return response.status(200).json({
      status: 'success',
      data: { users: users.map(safeUser) },
    });
  } catch (error) {
    throw handleDatabaseError(error);
  }
}

export async function getProfile(request, response) {
  const userId = request.user.sub;
  if (!isValidUserId(userId)) {
    return sendError(response, 404, 'User profile was not found.');
  }

  try {
    const user = await User.findById(userId).select(USER_FIELDS);
    if (!user) {
      return sendError(response, 404, 'User profile was not found.');
    }

    return response.status(200).json({
      status: 'success',
      data: { user: safeUser(user) },
    });
  } catch (error) {
    throw handleDatabaseError(error);
  }
}

export async function updateProfile(request, response) {
  const body = request.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return sendError(response, 400, 'A JSON object is required.');
  }

  const allowedFields = new Set(['name', 'email']);
  const fields = Object.keys(body);
  if (fields.length === 0) {
    return sendError(response, 400, 'At least one profile field is required.');
  }
  if (fields.some(field => !allowedFields.has(field))) {
    return sendError(response, 400, 'Only name and email can be updated in a profile.');
  }
  if (fields.some(field => typeof body[field] !== 'string')) {
    return sendError(response, 400, 'Profile fields must be strings.');
  }

  const userId = request.user.sub;
  if (!isValidUserId(userId)) {
    return sendError(response, 404, 'User profile was not found.');
  }

  try {
    const user = await User.findById(userId);
    if (!user) {
      return sendError(response, 404, 'User profile was not found.');
    }

    if (Object.hasOwn(body, 'name')) {
      user.name = body.name.trim();
    }
    if (Object.hasOwn(body, 'email')) {
      user.email = body.email.trim().toLowerCase();
    }

    await user.save();

    return response.status(200).json({
      status: 'success',
      data: { user: safeUser(user) },
    });
  } catch (error) {
    throw handleDatabaseError(error);
  }
}

export async function changePassword(request, response) {
  const body = request.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return sendError(response, 400, 'A JSON object is required.');
  }

  const allowedFields = new Set(['currentPassword', 'newPassword', 'confirmPassword']);
  const fields = Object.keys(body);
  if (fields.length !== allowedFields.size || fields.some(field => !allowedFields.has(field))) {
    return sendError(response, 400, 'Current, new, and confirmation passwords are required.');
  }
  if (fields.some(field => typeof body[field] !== 'string' || body[field].length === 0)) {
    return sendError(response, 400, 'Password fields must be non-empty strings.');
  }
  if (Buffer.byteLength(body.currentPassword, 'utf8') > 72) {
    return sendError(response, 400, 'Current password exceeds the maximum supported length.');
  }
  if (body.newPassword.length < 8) {
    return sendError(response, 400, 'New password must be at least 8 characters long.');
  }
  if (Buffer.byteLength(body.newPassword, 'utf8') > 72) {
    return sendError(response, 400, 'New password exceeds the maximum supported length.');
  }
  if (body.newPassword !== body.confirmPassword) {
    return sendError(response, 400, 'New password and confirmation do not match.');
  }

  const userId = request.user.sub;
  if (!isValidUserId(userId)) {
    return sendError(response, 404, 'User account was not found.');
  }

  try {
    const user = await User.findById(userId).select('+password +tokenVersion');
    if (!user) {
      return sendError(response, 404, 'User account was not found.');
    }

    const passwordMatches = await comparePassword(body.currentPassword, user.password);
    if (!passwordMatches) {
      return sendError(response, 401, 'Current password is incorrect.');
    }

    user.password = await hashPassword(body.newPassword);
    user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    await user.save();
    disconnectUserSockets(user._id);

    return response.status(200).json({
      status: 'success',
      message: 'Password changed successfully.',
    });
  } catch (error) {
    throw new ApplicationError(
      'An unexpected error occurred while changing the password.',
      500,
      error,
    );
  }
}

export async function getUserById(request, response) {
  if (!isValidUserId(request.params.id)) {
    return sendError(response, 400, 'User ID is invalid.');
  }

  try {
    const user = await User.findById(request.params.id).select(USER_FIELDS);
    if (!user) {
      return sendError(response, 404, 'User was not found.');
    }

    return response.status(200).json({
      status: 'success',
      data: { user: safeUser(user) },
    });
  } catch (error) {
    throw handleDatabaseError(error);
  }
}

export async function updateUser(request, response) {
  if (!isValidUserId(request.params.id)) {
    return sendError(response, 400, 'User ID is invalid.');
  }

  const body = request.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return sendError(response, 400, 'A JSON object is required.');
  }

  const allowedFields = new Set(['name', 'email', 'role']);
  const fields = Object.keys(body);
  if (fields.length === 0 || fields.some(field => !allowedFields.has(field))) {
    return sendError(response, 400, 'Only name, email, and role can be updated.');
  }

  for (const field of fields) {
    if (typeof body[field] !== 'string') {
      return sendError(response, 400, 'Updated user fields must be strings.');
    }
  }

  try {
    const user = await User.findById(request.params.id).select('+tokenVersion');
    if (!user) {
      return sendError(response, 404, 'User was not found.');
    }

    if (Object.hasOwn(body, 'name')) {
      user.name = body.name.trim();
    }
    if (Object.hasOwn(body, 'email')) {
      user.email = body.email.trim().toLowerCase();
    }
    const roleChanged = Object.hasOwn(body, 'role') && body.role !== user.role;
    if (roleChanged) {
      user.role = body.role;
      user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    }

    await user.save();
    if (roleChanged) disconnectUserSockets(user._id);

    return response.status(200).json({
      status: 'success',
      data: { user: safeUser(user) },
    });
  } catch (error) {
    throw handleDatabaseError(error);
  }
}

export async function deleteUser(request, response) {
  if (!isValidUserId(request.params.id)) {
    return sendError(response, 400, 'User ID is invalid.');
  }

  try {
    const user = await User.findById(request.params.id);
    if (!user) {
      return sendError(response, 404, 'User was not found.');
    }

    if (request.user.sub === user._id.toString()) {
      return sendError(response, 403, 'You cannot delete your own account.');
    }

    if (user.role === 'admin') {
      const adminCount = await User.countDocuments({ role: 'admin' });
      if (adminCount <= 1) {
        return sendError(response, 409, 'The last admin account cannot be deleted.');
      }
    }

    await user.deleteOne();
    disconnectUserSockets(user._id);

    return response.status(200).json({
      status: 'success',
      data: { user: safeUser(user) },
    });
  } catch (error) {
    throw handleDatabaseError(error);
  }
}
