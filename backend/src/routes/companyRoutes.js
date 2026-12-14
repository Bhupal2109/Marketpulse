import { Router } from 'express';
import { createCompany, deleteCompany, getCompanies, getCompanyById, getHighIntentCompaniesController, updateCompany } from '../controllers/companyController.js';
import { getCompanyAnalytics } from '../controllers/companyAnalyticsController.js';
import authMiddleware from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { requestSchemas } from '../validation/requestSchemas.js';

const router = Router();
const viewCompanyRoles = authorizeRoles('admin', 'sales_manager', 'sales_representative', 'marketing_manager');
const manageCompanyRoles = authorizeRoles('admin', 'sales_manager');

router.post('/', authMiddleware, manageCompanyRoles, validateRequest(requestSchemas.companyCreate), createCompany);
router.get('/', authMiddleware, viewCompanyRoles, validateRequest(requestSchemas.companyList), getCompanies);
router.get('/high-intent', authMiddleware, viewCompanyRoles, validateRequest(requestSchemas.companyHighIntentList), getHighIntentCompaniesController);
router.get('/analytics', authMiddleware, viewCompanyRoles, validateRequest(requestSchemas.companyAnalytics), getCompanyAnalytics);
router.get('/:id', authMiddleware, viewCompanyRoles, validateRequest(requestSchemas.companyRead), getCompanyById);
router.put('/:id', authMiddleware, manageCompanyRoles, validateRequest(requestSchemas.companyUpdate), updateCompany);
router.delete('/:id', authMiddleware, manageCompanyRoles, validateRequest(requestSchemas.companyDelete), deleteCompany);

export default router;
