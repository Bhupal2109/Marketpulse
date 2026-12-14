import mongoose from 'mongoose';
import Notification from '../models/Notification.js';
import { normalizeControllerError } from '../utils/applicationError.js';

const SAFE_FIELDS = '_id recipient type title message relatedTask relatedLead relatedCompany relatedCampaign isRead readAt createdAt updatedAt';
const LIST_QUERY_FIELDS = new Set(['page', 'limit', 'isRead']);

function sendError(response, status, message) {
  return response.status(status).json({ status: 'error', message });
}

function validRecipientId(request) {
  return mongoose.isObjectIdOrHexString(request.user?.sub);
}

function parsePositiveInteger(value, defaultValue) {
  if (value === undefined) return defaultValue;
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return null;

  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function safeNotification(notification) {
  return {
    _id: notification._id,
    recipient: notification.recipient,
    type: notification.type,
    title: notification.title,
    message: notification.message,
    relatedTask: notification.relatedTask ?? null,
    relatedLead: notification.relatedLead ?? null,
    relatedCompany: notification.relatedCompany ?? null,
    relatedCampaign: notification.relatedCampaign ?? null,
    isRead: notification.isRead,
    readAt: notification.readAt ?? null,
    createdAt: notification.createdAt,
    updatedAt: notification.updatedAt,
  };
}

async function listNotifications(request, response, fixedReadState) {
  if (!validRecipientId(request)) return sendError(response, 401, 'Authenticated user identity is invalid.');

  const query = request.query;
  if (Object.keys(query).some(key => !LIST_QUERY_FIELDS.has(key))
      || Object.values(query).some(value => typeof value !== 'string')) {
    return sendError(response, 400, 'Notification list query parameters are invalid.');
  }

  const page = parsePositiveInteger(query.page, 1);
  const limit = parsePositiveInteger(query.limit, 10);
  if (page === null || limit === null || limit > 100 || !Number.isSafeInteger((page - 1) * limit)) {
    return sendError(response, 400, 'Notification list query parameters are invalid.');
  }

  if (fixedReadState !== undefined && query.isRead !== undefined) {
    return sendError(response, 400, 'Notification list query parameters are invalid.');
  }

  let isRead = fixedReadState;
  if (isRead === undefined && query.isRead !== undefined) {
    if (query.isRead !== 'true' && query.isRead !== 'false') {
      return sendError(response, 400, 'Notification list query parameters are invalid.');
    }
    isRead = query.isRead === 'true';
  }

  const filter = { recipient: request.user.sub };
  if (isRead !== undefined) filter.isRead = isRead;
  const skip = (page - 1) * limit;

  try {
    const [notifications, total] = await Promise.all([
      Notification.find(filter)
        .select(SAFE_FIELDS)
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit),
      Notification.countDocuments(filter),
    ]);

    return response.status(200).json({
      data: notifications.map(safeNotification),
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) {
    throw normalizeControllerError(error, {
      unexpectedMessage: 'An unexpected error occurred while retrieving notifications.',
    });
  }
}

export function getNotifications(request, response) {
  return listNotifications(request, response);
}

export function getUnreadNotifications(request, response) {
  return listNotifications(request, response, false);
}

export async function markNotificationAsRead(request, response) {
  if (!validRecipientId(request)) return sendError(response, 401, 'Authenticated user identity is invalid.');
  if (!mongoose.isObjectIdOrHexString(request.params.id)) return sendError(response, 400, 'Notification ID is invalid.');

  try {
    const filter = { _id: request.params.id, recipient: request.user.sub };
    const notification = await Notification.findOneAndUpdate(
      { ...filter, isRead: false },
      { $set: { isRead: true, readAt: new Date() } },
      { returnDocument: 'after', runValidators: true },
    ).select(SAFE_FIELDS);

    if (notification) {
      return response.status(200).json({ status: 'success', data: { notification: safeNotification(notification) } });
    }

    const existingNotification = await Notification.findOne(filter).select(SAFE_FIELDS);
    if (!existingNotification) return sendError(response, 404, 'Notification was not found.');

    return response.status(200).json({ status: 'success', data: { notification: safeNotification(existingNotification) } });
  } catch (error) {
    throw normalizeControllerError(error, {
      unexpectedMessage: 'An unexpected error occurred while updating the notification.',
    });
  }
}

export async function markAllNotificationsAsRead(request, response) {
  if (!validRecipientId(request)) return sendError(response, 401, 'Authenticated user identity is invalid.');

  try {
    const result = await Notification.updateMany(
      { recipient: request.user.sub, isRead: false },
      { $set: { isRead: true, readAt: new Date() } },
    );

    return response.status(200).json({
      status: 'success',
      data: { updatedCount: result.modifiedCount },
    });
  } catch (error) {
    throw normalizeControllerError(error, {
      unexpectedMessage: 'An unexpected error occurred while updating notifications.',
    });
  }
}

export async function deleteNotification(request, response) {
  if (!validRecipientId(request)) return sendError(response, 401, 'Authenticated user identity is invalid.');
  if (!mongoose.isObjectIdOrHexString(request.params.id)) return sendError(response, 400, 'Notification ID is invalid.');

  try {
    const result = await Notification.deleteOne({ _id: request.params.id, recipient: request.user.sub });
    if (!result.deletedCount) return sendError(response, 404, 'Notification was not found.');

    return response.status(200).json({ status: 'success', message: 'Notification deleted successfully.' });
  } catch (error) {
    throw normalizeControllerError(error, {
      unexpectedMessage: 'An unexpected error occurred while deleting the notification.',
    });
  }
}
