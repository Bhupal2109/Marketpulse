import { Router } from 'express';
import { createTask, deleteTask, getTaskById, getTasks, updateTask } from '../controllers/taskController.js';
import authMiddleware from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { requestSchemas } from '../validation/requestSchemas.js';

const router = Router();
const createTaskRoles = authorizeRoles('admin', 'sales_manager', 'marketing_manager');

router.post('/', authMiddleware, createTaskRoles, validateRequest(requestSchemas.taskCreate), createTask);
router.get('/', authMiddleware, validateRequest(requestSchemas.taskList), getTasks);
router.get('/:id', authMiddleware, validateRequest(requestSchemas.taskRead), getTaskById);
router.put('/:id', authMiddleware, validateRequest(requestSchemas.taskUpdate), updateTask);
router.delete('/:id', authMiddleware, validateRequest(requestSchemas.taskDelete), deleteTask);

export default router;
