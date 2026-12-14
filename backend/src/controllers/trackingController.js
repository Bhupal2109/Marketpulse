import Activity from '../models/Activity.js';
import { normalizeControllerError } from '../utils/applicationError.js';

const TRACKING_FIELDS = new Set(['visitorId', 'eventType', 'visitedPage', 'sessionId', 'metadata']);
const EVENT_TYPES = new Set(Activity.schema.path('eventType').enumValues);
const MAX_VISITOR_ID_LENGTH = 128;
const MAX_PAGE_LENGTH = 2048;
const MAX_SESSION_ID_LENGTH = 128;
const MAX_METADATA_BYTES = 4096;
const SENSITIVE_METADATA_KEYS = new Set([
  'address', 'authorization', 'dateofbirth', 'dob', 'email', 'firstname', 'fullname',
  'lastname', 'mobile', 'name', 'password', 'phone', 'ssn', 'token',
]);

function sendError(response, status, message) {
  return response.status(status).json({ status: 'error', message });
}

function safeActivity(activity) {
  return {
    _id: activity._id,
    company: activity.company ?? null,
    campaign: activity.campaign ?? null,
    visitorId: activity.visitorId ?? null,
    eventType: activity.eventType,
    visitedPage: activity.visitedPage,
    sessionId: activity.sessionId,
    occurredAt: activity.occurredAt,
    metadata: activity.metadata ?? {},
    createdAt: activity.createdAt,
    updatedAt: activity.updatedAt,
  };
}

function hasOnlySupportedFields(body) {
  return Object.keys(body).every(field => TRACKING_FIELDS.has(field));
}

function containsSensitiveMetadataKey(value) {
  if (Array.isArray(value)) return value.some(containsSensitiveMetadataKey);
  if (!value || typeof value !== 'object') return false;

  return Object.entries(value).some(([key, child]) => (
    SENSITIVE_METADATA_KEYS.has(key.replace(/[^a-z]/gi, '').toLowerCase())
    || containsSensitiveMetadataKey(child)
  ));
}

function validNonEmptyString(value, maxLength) {
  return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= maxLength;
}

export async function recordWebsiteActivity(request, response) {
  const body = request.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return sendError(response, 400, 'A JSON object is required.');
  }
  if (!hasOnlySupportedFields(body)) {
    return sendError(response, 400, 'Tracking request contains unsupported fields.');
  }

  if (!Object.hasOwn(body, 'eventType') || typeof body.eventType !== 'string' || !EVENT_TYPES.has(body.eventType)) {
    return sendError(response, 400, 'A supported eventType is required.');
  }
  if (!validNonEmptyString(body.visitedPage, MAX_PAGE_LENGTH)) {
    return sendError(response, 400, 'visitedPage must be a non-empty string within the allowed length.');
  }
  if (!validNonEmptyString(body.sessionId, MAX_SESSION_ID_LENGTH)) {
    return sendError(response, 400, 'sessionId must be a non-empty string within the allowed length.');
  }
  if (Object.hasOwn(body, 'visitorId') && !validNonEmptyString(body.visitorId, MAX_VISITOR_ID_LENGTH)) {
    return sendError(response, 400, 'visitorId must be a non-empty string within the allowed length.');
  }
  if (Object.hasOwn(body, 'metadata')
      && (!body.metadata || typeof body.metadata !== 'object' || Array.isArray(body.metadata))) {
    return sendError(response, 400, 'metadata must be a JSON object.');
  }
  if (Object.hasOwn(body, 'metadata')) {
    const metadataSize = Buffer.byteLength(JSON.stringify(body.metadata), 'utf8');
    if (metadataSize > MAX_METADATA_BYTES) {
      return sendError(response, 400, 'metadata exceeds the allowed size.');
    }
    if (containsSensitiveMetadataKey(body.metadata)) {
      return sendError(response, 400, 'metadata cannot contain sensitive personal or credential fields.');
    }
  }

  const visitorId = body.visitorId?.trim();
  if (!visitorId) return sendError(response, 400, 'A non-empty visitorId is required.');

  try {
    const activity = new Activity({
      visitorId,
      eventType: body.eventType,
      visitedPage: body.visitedPage.trim(),
      sessionId: body.sessionId.trim(),
      occurredAt: new Date(),
      ...(Object.hasOwn(body, 'metadata') ? { metadata: body.metadata } : {}),
    });
    await activity.save();

    return response.status(201).json({
      status: 'success',
      message: 'Activity recorded successfully.',
      data: {
        activity: safeActivity(activity),
      },
    });
  } catch (error) {
    throw normalizeControllerError(error, {
      validationMessage: 'Activity data is invalid.',
      unexpectedMessage: 'An unexpected error occurred while recording activity.',
    });
  }
}
