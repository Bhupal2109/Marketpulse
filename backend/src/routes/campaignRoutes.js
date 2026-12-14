import { Router } from 'express';
import {
  createCampaign,
  deleteCampaign,
  getCampaignById,
  getCampaigns,
  updateCampaign,
} from '../controllers/campaignController.js';
import { getCampaignAnalytics } from '../controllers/campaignAnalyticsController.js';
import { getCampaignPerformanceAnalytics } from '../controllers/campaignPerformanceAnalyticsController.js';
import authMiddleware from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { requestSchemas } from '../validation/requestSchemas.js';

const router = Router();
const readCampaignRoles = authorizeRoles('admin', 'sales_manager', 'sales_representative', 'marketing_manager');
const manageCampaignRoles = authorizeRoles('admin', 'sales_manager');
const updateCampaignRoles = authorizeRoles('admin', 'sales_manager', 'marketing_manager');

router.post('/', authMiddleware, manageCampaignRoles, validateRequest(requestSchemas.campaignCreate), createCampaign);
router.get('/performance', authMiddleware, readCampaignRoles, validateRequest(requestSchemas.campaignPerformance), getCampaignPerformanceAnalytics);
router.get('/', authMiddleware, readCampaignRoles, validateRequest(requestSchemas.campaignList), getCampaigns);
router.get('/:id/analytics', authMiddleware, readCampaignRoles, validateRequest(requestSchemas.campaignAnalytics), getCampaignAnalytics);
router.get('/:id', authMiddleware, readCampaignRoles, validateRequest(requestSchemas.campaignRead), getCampaignById);
router.put('/:id', authMiddleware, updateCampaignRoles, validateRequest(requestSchemas.campaignUpdate), updateCampaign);
router.delete('/:id', authMiddleware, manageCampaignRoles, validateRequest(requestSchemas.campaignDelete), deleteCampaign);

export default router;
