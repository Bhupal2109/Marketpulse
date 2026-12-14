import express, { Router } from 'express';
import { recordWebsiteActivity } from '../controllers/trackingController.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { ApplicationError } from '../utils/applicationError.js';
import { requestSchemas } from '../validation/requestSchemas.js';

const router = Router();

const allowedOrigins = new Set([
  'http://localhost:5174',
  'http://127.0.0.1:5174',
]);
const trackingRateLimit = createRateLimiter({ limit: 60, windowMs: 60 * 1000 });

router.use((request, response, next) => {
  const origin = request.get('Origin');
  if (origin && allowedOrigins.has(origin)) {
    response.set('Access-Control-Allow-Origin', origin);
    response.vary('Origin');
    response.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
    response.set('Access-Control-Allow-Headers', 'Content-Type');
  }

  if (request.method === 'OPTIONS') {
    if (origin && !allowedOrigins.has(origin)) {
      return response.status(403).json({ status: 'error', message: 'Origin is not allowed.' });
    }
    return response.sendStatus(204);
  }

  return next();
});

router.post(
  '/',
  trackingRateLimit,
  express.json({ limit: '12kb' }),
  validateRequest(requestSchemas.tracking),
  recordWebsiteActivity,
);
router.use((error, _request, _response, next) => {
  if (error instanceof ApplicationError) return next(error);
  if (error.type === 'entity.too.large') {
    return next(new ApplicationError('Tracking request is too large.', 413, error));
  }
  if (error instanceof SyntaxError && error.status === 400) {
    return next(new ApplicationError('Tracking request must contain valid JSON.', 400, error));
  }
  return next(new ApplicationError('An unexpected tracking error occurred.', 500, error));
});

export default router;
