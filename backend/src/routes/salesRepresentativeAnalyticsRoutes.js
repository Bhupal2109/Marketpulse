import { Router } from 'express';
import { getSalesRepresentativePerformanceAnalytics } from '../controllers/salesRepresentativeAnalyticsController.js';
import authMiddleware from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { requestSchemas } from '../validation/requestSchemas.js';

const router = Router();
const viewPerformanceRoles = authorizeRoles('admin', 'sales_manager', 'sales_representative');

router.get('/performance', authMiddleware, viewPerformanceRoles, validateRequest(requestSchemas.salesRepresentativeAnalytics), getSalesRepresentativePerformanceAnalytics);

export default router;
