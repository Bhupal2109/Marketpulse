import { Router } from 'express';
import { createActivity, getActivities, getActivityById } from '../controllers/activityController.js';
import authMiddleware from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { requestSchemas } from '../validation/requestSchemas.js';

const router = Router();
const viewActivityRoles = authorizeRoles('admin', 'sales_manager', 'sales_representative', 'marketing_manager');
const createActivityRoles = authorizeRoles('admin', 'sales_manager');

router.post('/', authMiddleware, createActivityRoles, validateRequest(requestSchemas.activityCreate), createActivity);
router.get('/', authMiddleware, viewActivityRoles, validateRequest(requestSchemas.activityList), getActivities);
router.get('/:id', authMiddleware, viewActivityRoles, validateRequest(requestSchemas.activityRead), getActivityById);

export default router;
