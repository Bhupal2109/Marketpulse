export class ApplicationError extends Error {
  constructor(message, statusCode, cause, details) {
    super(message);
    this.name = 'ApplicationError';
    this.statusCode = statusCode;
    if (cause !== undefined) this.cause = cause;
    if (details !== undefined) this.details = details;
  }
}

export function normalizeControllerError(error, {
  duplicateMessage = 'A record with the submitted unique value already exists.',
  validationMessage = 'Request data is invalid.',
  unexpectedMessage = 'An unexpected error occurred.',
} = {}) {
  if (error instanceof ApplicationError) return error;

  if (error?.code === 11000) {
    return new ApplicationError(duplicateMessage, 409, error);
  }

  if (error?.name === 'ValidationError'
      || error?.name === 'CastError'
      || error?.name === 'StrictModeError') {
    return new ApplicationError(validationMessage, 400, error);
  }

  return new ApplicationError(unexpectedMessage, 500, error);
}
