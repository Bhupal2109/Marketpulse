import { Router } from 'express';
import { changePassword, deleteUser, getProfile, getUserById, getUsers, updateProfile, updateUser } from '../controllers/userController.js';
import authMiddleware from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { requestSchemas } from '../validation/requestSchemas.js';

const router = Router();
const requireAdmin = [authMiddleware, authorizeRoles('admin')];

router.get('/profile', authMiddleware, validateRequest(requestSchemas.profileRead), getProfile);
router.put('/profile', authMiddleware, validateRequest(requestSchemas.profileUpdate), updateProfile);
router.put('/change-password', authMiddleware, validateRequest(requestSchemas.passwordChange), changePassword);

router.get('/', ...requireAdmin, validateRequest(requestSchemas.usersList), getUsers);
router.get('/:id', ...requireAdmin, validateRequest(requestSchemas.userRead), getUserById);
router.put('/:id', ...requireAdmin, validateRequest(requestSchemas.userUpdate), updateUser);
router.delete('/:id', ...requireAdmin, validateRequest(requestSchemas.userDelete), deleteUser);

export default router;
