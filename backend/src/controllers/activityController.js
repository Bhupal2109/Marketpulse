import mongoose from 'mongoose';
import Activity from '../models/Activity.js';
import Campaign from '../models/Campaign.js';
import Company from '../models/Company.js';
import { normalizeControllerError } from '../utils/applicationError.js';

const ACTIVITY_FIELDS = '_id company campaign visitorId eventType visitedPage sessionId occurredAt metadata createdAt updatedAt';
const CREATE_FIELDS = new Set(['company', 'campaign', 'visitorId', 'eventType', 'visitedPage', 'sessionId', 'occurredAt', 'metadata']);
const LIST_QUERY_FIELDS = new Set(['company', 'visitorId', 'eventType', 'sessionId', 'page', 'limit']);
const ACTIVITY_EVENT_TYPES = new Set(Activity.schema.path('eventType').enumValues);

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

function handleActivityError(error) {
  return normalizeControllerError(error, {
    validationMessage: 'Activity data is invalid.',
    unexpectedMessage: 'An unexpected error occurred while managing activities.',
  });
}

function isObjectId(value) {
  return mongoose.isObjectIdOrHexString(value);
}

function hasOnlyFields(body, allowedFields) {
  return Object.keys(body).every(field => allowedFields.has(field));
}

function parsePositiveInteger(value, defaultValue) {
  if (value === undefined) return defaultValue;
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return null;

  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function invalidListQuery(response) {
  return sendError(response, 400, 'Activity list query parameters are invalid.');
}

export async function createActivity(request, response) {
  const body = request.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return sendError(response, 400, 'A JSON object is required.');
  }
  if (!hasOnlyFields(body, CREATE_FIELDS)) {
    return sendError(response, 400, 'Activity fields are unsupported.');
  }

  const fields = ['eventType', 'visitedPage', 'sessionId'];
  if (fields.some(field => typeof body[field] !== 'string' || !body[field].trim())) {
    return sendError(response, 400, 'Event type, visited page, and session ID are required as non-empty strings.');
  }

  const eventType = body.eventType.trim();
  if (!ACTIVITY_EVENT_TYPES.has(eventType)) {
    return sendError(response, 400, 'Event type is not supported.');
  }

  if (Object.hasOwn(body, 'company') && (typeof body.company !== 'string' || !body.company.trim())) {
    return sendError(response, 400, 'Company ID must be a non-empty string.');
  }
  if (Object.hasOwn(body, 'campaign') && (typeof body.campaign !== 'string' || !body.campaign.trim())) {
    return sendError(response, 400, 'Campaign ID must be a non-empty string.');
  }
  if (Object.hasOwn(body, 'visitorId') && (typeof body.visitorId !== 'string' || !body.visitorId.trim())) {
    return sendError(response, 400, 'Visitor ID must be a non-empty string.');
  }
  if (Object.hasOwn(body, 'occurredAt')
      && (typeof body.occurredAt !== 'string' || !body.occurredAt.trim() || Number.isNaN(Date.parse(body.occurredAt)))) {
    return sendError(response, 400, 'Occurred-at must be a valid date string.');
  }
  if (Object.hasOwn(body, 'metadata')
      && (!body.metadata || typeof body.metadata !== 'object' || Array.isArray(body.metadata))) {
    return sendError(response, 400, 'Metadata must be a JSON object.');
  }

  const companyId = body.company?.trim();
  const campaignId = body.campaign?.trim();
  const visitorId = body.visitorId?.trim();
  if (!companyId && !visitorId) {
    return sendError(response, 400, 'A company or visitor ID is required.');
  }
  if (companyId && !isObjectId(companyId)) {
    return sendError(response, 400, 'Company ID is invalid.');
  }
  if (campaignId && !isObjectId(campaignId)) {
    return sendError(response, 400, 'Campaign ID is invalid.');
  }

  try {
    if (companyId) {
      const company = await Company.findById(companyId).select('_id');
      if (!company) {
        return sendError(response, 404, 'Company was not found.');
      }
    }
    if (campaignId) {
      const campaign = await Campaign.findById(campaignId).select('_id');
      if (!campaign) return sendError(response, 404, 'Campaign was not found.');
    }

    const activity = new Activity({
      ...(companyId ? { company: companyId } : {}),
      ...(campaignId ? { campaign: campaignId } : {}),
      ...(visitorId ? { visitorId } : {}),
      eventType,
      visitedPage: body.visitedPage.trim(),
      sessionId: body.sessionId.trim(),
      ...(Object.hasOwn(body, 'occurredAt') ? { occurredAt: new Date(body.occurredAt) } : {}),
      ...(Object.hasOwn(body, 'metadata') ? { metadata: body.metadata } : {}),
    });
    await activity.save();

    return response.status(201).json({
      status: 'success',
      data: { activity: safeActivity(activity) },
    });
  } catch (error) {
    throw handleActivityError(error);
  }
}

export async function getActivities(request, response) {
  const query = request.query;
  const queryFields = Object.keys(query);
  if (queryFields.some(field => !LIST_QUERY_FIELDS.has(field))
      || queryFields.some(field => typeof query[field] !== 'string')) {
    return invalidListQuery(response);
  }

  const filter = {};
  if (Object.hasOwn(query, 'company')) {
    const companyId = query.company.trim();
    if (!companyId || !isObjectId(companyId)) return invalidListQuery(response);
    filter.company = companyId;
  }
  if (Object.hasOwn(query, 'visitorId')) {
    const visitorId = query.visitorId.trim();
    if (!visitorId) return invalidListQuery(response);
    filter.visitorId = visitorId;
  }
  if (Object.hasOwn(query, 'eventType')) {
    const eventType = query.eventType.trim();
    if (!ACTIVITY_EVENT_TYPES.has(eventType)) return invalidListQuery(response);
    filter.eventType = eventType;
  }
  if (Object.hasOwn(query, 'sessionId')) {
    const sessionId = query.sessionId.trim();
    if (!sessionId) return invalidListQuery(response);
    filter.sessionId = sessionId;
  }

  const page = parsePositiveInteger(query.page, 1);
  const limit = parsePositiveInteger(query.limit, 10);
  if (page === null || limit === null || limit > 100) return invalidListQuery(response);

  const skip = (page - 1) * limit;
  if (!Number.isSafeInteger(skip)) return invalidListQuery(response);

  try {
    const [activities, total] = await Promise.all([
      Activity.find(filter)
        .select(ACTIVITY_FIELDS)
        .sort({ occurredAt: -1 })
        .skip(skip)
        .limit(limit),
      Activity.countDocuments(filter),
    ]);

    return response.status(200).json({
      data: activities.map(safeActivity),
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    throw handleActivityError(error);
  }
}

export async function getActivityById(request, response) {
  if (!isObjectId(request.params.id)) {
    return sendError(response, 400, 'Activity ID is invalid.');
  }

  try {
    const activity = await Activity.findById(request.params.id).select(ACTIVITY_FIELDS);
    if (!activity) {
      return sendError(response, 404, 'Activity was not found.');
    }

    return response.status(200).json({
      status: 'success',
      data: { activity: safeActivity(activity) },
    });
  } catch (error) {
    throw handleActivityError(error);
  }
}
