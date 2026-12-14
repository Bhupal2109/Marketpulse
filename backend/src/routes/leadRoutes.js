import { Router } from 'express';
import { assignLead, createLead, deleteLead, getLeadById, getLeads, updateLead, updateLeadStage } from '../controllers/leadController.js';
import { getLeadAnalytics } from '../controllers/leadAnalyticsController.js';
import authMiddleware from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { requestSchemas } from '../validation/requestSchemas.js';

const router = Router();
const viewLeadRoles = authorizeRoles('admin', 'sales_manager', 'sales_representative', 'marketing_manager');
const manageLeadRoles = authorizeRoles('admin', 'sales_manager');

router.post('/', authMiddleware, manageLeadRoles, validateRequest(requestSchemas.leadCreate), createLead);
router.get('/analytics', authMiddleware, viewLeadRoles, validateRequest(requestSchemas.leadAnalytics), getLeadAnalytics);
router.get('/', authMiddleware, viewLeadRoles, validateRequest(requestSchemas.leadList), getLeads);
router.patch('/:id/assign', authMiddleware, manageLeadRoles, validateRequest(requestSchemas.leadAssign), assignLead);
router.patch('/:id/stage', authMiddleware, viewLeadRoles, validateRequest(requestSchemas.leadStage), updateLeadStage);
router.get('/:id', authMiddleware, viewLeadRoles, validateRequest(requestSchemas.leadRead), getLeadById);
router.put('/:id', authMiddleware, manageLeadRoles, validateRequest(requestSchemas.leadUpdate), updateLead);
router.delete('/:id', authMiddleware, manageLeadRoles, validateRequest(requestSchemas.leadDelete), deleteLead);

export default router;
