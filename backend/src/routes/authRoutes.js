import { Router } from 'express';
import { loginUser, registerUser } from '../controllers/authController.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { requestSchemas } from '../validation/requestSchemas.js';

const router = Router();
const loginRateLimit = createRateLimiter({ limit: 10, windowMs: 15 * 60 * 1000 });

router.post('/register', validateRequest(requestSchemas.register), registerUser);
router.post('/login', loginRateLimit, validateRequest(requestSchemas.login), loginUser);

export default router;
