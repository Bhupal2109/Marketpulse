import { Router } from 'express';
import { getDashboardSummary } from '../controllers/dashboardAnalyticsController.js';
import authMiddleware from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { requestSchemas } from '../validation/requestSchemas.js';

const router = Router();
const readDashboardRoles = authorizeRoles('admin', 'sales_manager', 'sales_representative', 'marketing_manager');

router.get('/summary', authMiddleware, readDashboardRoles, validateRequest(requestSchemas.dashboardSummary), getDashboardSummary);

export default router;
