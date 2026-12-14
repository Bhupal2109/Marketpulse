import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { ApplicationError } from '../utils/applicationError.js';

function classifyError(error) {
  if (error instanceof ApplicationError) {
    return { statusCode: error.statusCode, message: error.message };
  }

  if (error?.code === 11000) {
    return { statusCode: 409, message: 'A record with the submitted unique value already exists.' };
  }

  if (error instanceof mongoose.Error.ValidationError || error?.name === 'ValidationError') {
    return { statusCode: 400, message: 'Request validation failed.' };
  }

  if (error instanceof mongoose.Error.CastError || error?.name === 'CastError') {
    return { statusCode: 400, message: 'Invalid identifier or value.' };
  }

  if (error instanceof jwt.JsonWebTokenError || error instanceof jwt.TokenExpiredError) {
    return { statusCode: 401, message: 'Authentication token is missing or invalid.' };
  }

  if (error?.type === 'entity.parse.failed') {
    return { statusCode: 400, message: 'Request body must contain valid JSON.' };
  }

  if (error?.type === 'entity.too.large') {
    return { statusCode: 413, message: 'Request body is too large.' };
  }

  return { statusCode: 500, message: 'An unexpected server error occurred.' };
}

export default function errorHandler(error, _request, response, next) {
  if (response.headersSent) return next(error);

  const { statusCode, message } = classifyError(error);
  const body = { status: 'error', message };
  if (error instanceof ApplicationError && Array.isArray(error.details)) {
    body.errors = error.details;
  }

  if (process.env.NODE_ENV === 'development') {
    body.debug = {
      name: error?.name ?? 'Error',
      stack: typeof error?.stack === 'string'
        ? error.stack.split('\n').slice(1)
        : [],
    };
  }

  return response.status(statusCode).json(body);
}
