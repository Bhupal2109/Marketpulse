import { Router } from 'express';
import {
  addCampaignAccounts,
  getCampaignAccounts,
  removeCampaignAccount,
} from '../controllers/campaignAccountController.js';
import authMiddleware from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { requestSchemas } from '../validation/requestSchemas.js';

const router = Router({ mergeParams: true });
const viewTargetRoles = authorizeRoles('admin', 'sales_manager', 'sales_representative', 'marketing_manager');
const manageTargetRoles = authorizeRoles('admin', 'sales_manager', 'marketing_manager');

router.post('/', authMiddleware, manageTargetRoles, validateRequest(requestSchemas.campaignTargetAdd), addCampaignAccounts);
router.get('/', authMiddleware, viewTargetRoles, validateRequest(requestSchemas.campaignTargetList), getCampaignAccounts);
router.delete('/:companyId', authMiddleware, manageTargetRoles, validateRequest(requestSchemas.campaignTargetRemove), removeCampaignAccount);

export default router;
