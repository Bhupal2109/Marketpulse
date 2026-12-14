import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { comparePassword, hashPassword } from '../utils/password.js';
import { ApplicationError, normalizeControllerError } from '../utils/applicationError.js';

const JWT_EXPIRES_IN = '1d';

const invalidRequest = (response, message) => response.status(400).json({
  status: 'error',
  message,
});

export async function registerUser(request, response) {
  const body = request.body;

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return invalidRequest(response, 'A JSON object is required.');
  }

  const { name, email, password } = body;

  if (typeof name !== 'string' || typeof email !== 'string' || typeof password !== 'string') {
    return invalidRequest(response, 'Name, email, and password must be provided as strings.');
  }

  const normalizedName = name.trim();
  const normalizedEmail = email.trim().toLowerCase();

  if (!normalizedName) {
    return invalidRequest(response, 'Name cannot be empty.');
  }

  if (!normalizedEmail) {
    return invalidRequest(response, 'Email cannot be empty.');
  }

  if (password.length < 8) {
    return invalidRequest(response, 'Password must be at least 8 characters long.');
  }

  if (Buffer.byteLength(password, 'utf8') > 72) {
    return invalidRequest(response, 'Password must be no more than 72 UTF-8 bytes for bcrypt.');
  }

  try {
    const user = new User({
      name: normalizedName,
      email: normalizedEmail,
      password,
      role: 'sales_representative',
    });

    await user.validate();

    const existingUser = await User.exists({ email: normalizedEmail });
    if (existingUser) {
      return response.status(409).json({
        status: 'error',
        message: 'An account with this email already exists.',
      });
    }

    user.password = await hashPassword(password);
    await user.save();

    return response.status(201).json({
      status: 'success',
      message: 'User registered successfully.',
      data: {
        user: {
          _id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
          createdAt: user.createdAt,
          updatedAt: user.updatedAt,
        },
      },
    });
  } catch (error) {
    throw normalizeControllerError(error, {
      duplicateMessage: 'An account with this email already exists.',
      validationMessage: 'Registration data is invalid.',
      unexpectedMessage: 'An unexpected error occurred while registering the user.',
    });
  }
}

export async function loginUser(request, response) {
  const body = request.body;

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return invalidRequest(response, 'A JSON object is required.');
  }

  const { email, password } = body;

  if (typeof email !== 'string' || typeof password !== 'string') {
    return invalidRequest(response, 'Email and password must be provided as strings.');
  }

  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail || password.length === 0) {
    return invalidRequest(response, 'Email and password are required.');
  }

  if (Buffer.byteLength(password, 'utf8') > 72) {
    return invalidRequest(response, 'Password must be no more than 72 UTF-8 bytes for bcrypt.');
  }

  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret) {
    throw new ApplicationError('An unexpected error occurred while logging in.', 500);
  }

  try {
    const user = await User.findOne({ email: normalizedEmail }).select('+password +tokenVersion');

    if (!user || !await comparePassword(password, user.password)) {
      return response.status(401).json({
        status: 'error',
        message: 'Invalid email or password.',
      });
    }

    const token = jwt.sign(
      {
        sub: user._id.toString(),
        role: user.role,
        tokenVersion: user.tokenVersion ?? 0,
      },
      jwtSecret,
      { expiresIn: JWT_EXPIRES_IN },
    );

    return response.status(200).json({
      status: 'success',
      message: 'Login successful.',
      data: {
        token,
        user: {
          _id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
        },
      },
    });
  } catch (error) {
    throw normalizeControllerError(error, {
      unexpectedMessage: 'An unexpected error occurred while logging in.',
    });
  }
}
