import { Router } from 'express';
import {
  deleteNotification,
  getNotifications,
  getUnreadNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from '../controllers/notificationController.js';
import authMiddleware from '../middleware/authMiddleware.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { requestSchemas } from '../validation/requestSchemas.js';

const router = Router();

router.use(authMiddleware);
router.get('/unread', validateRequest(requestSchemas.notificationUnreadList), getUnreadNotifications);
router.patch('/read-all', validateRequest(requestSchemas.notificationReadAll), markAllNotificationsAsRead);
router.get('/', validateRequest(requestSchemas.notificationList), getNotifications);
router.patch('/:id/read', validateRequest(requestSchemas.notificationRead), markNotificationAsRead);
router.delete('/:id', validateRequest(requestSchemas.notificationDelete), deleteNotification);

export default router;
