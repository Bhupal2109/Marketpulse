import mongoose from 'mongoose';
import Notification from '../models/Notification.js';
import socketAuthMiddleware from '../middleware/socketAuthMiddleware.js';

const NOTIFICATION_ROOM_PREFIX = 'user:';
const NOTIFICATION_EVENT = 'notification:new';
const SAFE_NOTIFICATION_FIELDS = '_id recipient type title message relatedTask relatedLead relatedCompany relatedCampaign isRead readAt createdAt updatedAt';
const initializedServers = new WeakSet();
let socketServer;

function userRoom(userId) {
  return `${NOTIFICATION_ROOM_PREFIX}${userId}`;
}

function safeNotification(notification) {
  return {
    _id: String(notification._id),
    recipient: String(notification.recipient),
    type: notification.type,
    title: notification.title,
    message: notification.message,
    relatedTask: notification.relatedTask ? String(notification.relatedTask) : null,
    relatedLead: notification.relatedLead ? String(notification.relatedLead) : null,
    relatedCompany: notification.relatedCompany ? String(notification.relatedCompany) : null,
    relatedCampaign: notification.relatedCampaign ? String(notification.relatedCampaign) : null,
    isRead: notification.isRead,
    readAt: notification.readAt ?? null,
    createdAt: notification.createdAt,
    updatedAt: notification.updatedAt,
  };
}

export function initializeNotificationSockets(io) {
  if (initializedServers.has(io)) return;
  initializedServers.add(io);
  socketServer = io;

  io.use(socketAuthMiddleware);
  io.on('connection', (socket) => {
    socket.join(userRoom(socket.data.user.sub));
    console.info('Authenticated Socket.IO client connected.');

    socket.on('disconnect', () => {
      console.info('Socket.IO client disconnected.');
    });
  });

  io.engine.on('connection_error', (error) => {
    console.warn(`Socket.IO connection error (${error.code ?? 'unknown'}).`);
  });
}

export async function emitNotificationToRecipient(notificationId) {
  if (!socketServer) throw new Error('Notification Socket.IO server is not initialized.');
  if (!mongoose.isObjectIdOrHexString(notificationId)) {
    throw new TypeError('A valid notification ID is required.');
  }

  const notification = await Notification.findById(notificationId)
    .select(SAFE_NOTIFICATION_FIELDS)
    .lean();

  if (!notification) return false;

  const recipientRoom = userRoom(String(notification.recipient));
  if (!socketServer.sockets.adapter.rooms.get(recipientRoom)?.size) return false;

  socketServer.to(recipientRoom).emit(NOTIFICATION_EVENT, safeNotification(notification));
  return true;
}

export function disconnectUserSockets(userId) {
  if (!mongoose.isObjectIdOrHexString(userId)) {
    throw new TypeError('A valid User ID is required.');
  }
  if (!socketServer) return false;

  socketServer.in(userRoom(String(userId))).disconnectSockets(true);
  return true;
}
