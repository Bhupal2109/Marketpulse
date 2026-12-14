import { Router } from 'express';
import { createContact, deleteContact, getContactById, getContacts, updateContact } from '../controllers/contactController.js';
import authMiddleware from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { requestSchemas } from '../validation/requestSchemas.js';

const router = Router();
const viewContactRoles = authorizeRoles('admin', 'sales_manager', 'sales_representative', 'marketing_manager');
const manageContactRoles = authorizeRoles('admin', 'sales_manager');

router.post('/', authMiddleware, manageContactRoles, validateRequest(requestSchemas.contactCreate), createContact);
router.get('/', authMiddleware, viewContactRoles, validateRequest(requestSchemas.contactList), getContacts);
router.get('/:id', authMiddleware, viewContactRoles, validateRequest(requestSchemas.contactRead), getContactById);
router.put('/:id', authMiddleware, manageContactRoles, validateRequest(requestSchemas.contactUpdate), updateContact);
router.delete('/:id', authMiddleware, manageContactRoles, validateRequest(requestSchemas.contactDelete), deleteContact);

export default router;
