import mongoose from 'mongoose';
import Campaign from '../models/Campaign.js';
import { normalizeControllerError } from '../utils/applicationError.js';

const CAMPAIGN_FIELDS = '_id name description type budget status startDate endDate owner createdAt updatedAt';
const CREATE_FIELDS = new Set(['name', 'description', 'type', 'budget', 'status', 'startDate', 'endDate']);
const UPDATE_FIELDS = CREATE_FIELDS;
const LIST_QUERY_FIELDS = new Set(['page', 'limit']);

function sendError(response, status, message) {
  return response.status(status).json({ status: 'error', message });
}

function safeCampaign(campaign) {
  return {
    _id: campaign._id,
    name: campaign.name,
    description: campaign.description ?? null,
    type: campaign.type,
    budget: campaign.budget,
    status: campaign.status,
    startDate: campaign.startDate ?? null,
    endDate: campaign.endDate ?? null,
    owner: campaign.owner,
    createdAt: campaign.createdAt,
    updatedAt: campaign.updatedAt,
  };
}

function handleCampaignError(error) {
  return normalizeControllerError(error, {
    validationMessage: 'Campaign data is invalid.',
    unexpectedMessage: 'An unexpected error occurred while managing campaigns.',
  });
}

function parsePositiveInteger(value, defaultValue) {
  if (value === undefined) return defaultValue;
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return null;

  const parsedValue = Number(value);
  return Number.isSafeInteger(parsedValue) && parsedValue > 0 ? parsedValue : null;
}

function validateBody(response, body, allowedFields, requiredFields = []) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    sendError(response, 400, 'A JSON object is required.');
    return false;
  }

  const fields = Object.keys(body);
  if (!fields.length || fields.some(field => !allowedFields.has(field))) {
    sendError(response, 400, 'Campaign fields are missing or unsupported.');
    return false;
  }

  if (requiredFields.some(field => !Object.hasOwn(body, field))) {
    sendError(response, 400, 'Campaign name and type are required.');
    return false;
  }

  for (const field of ['name', 'description', 'type', 'status']) {
    if (Object.hasOwn(body, field) && typeof body[field] !== 'string') {
      sendError(response, 400, 'Campaign text fields must be strings.');
      return false;
    }
  }

  if (Object.hasOwn(body, 'name') && !body.name.trim()) {
    sendError(response, 400, 'Campaign name cannot be empty.');
    return false;
  }
  if (Object.hasOwn(body, 'type') && !body.type.trim()) {
    sendError(response, 400, 'Campaign type cannot be empty.');
    return false;
  }
  if (Object.hasOwn(body, 'budget') && (typeof body.budget !== 'number' || !Number.isFinite(body.budget))) {
    sendError(response, 400, 'Campaign budget must be a valid number.');
    return false;
  }

  for (const field of ['startDate', 'endDate']) {
    if (!Object.hasOwn(body, field) || body[field] === null) continue;
    if (typeof body[field] !== 'string' || !Number.isFinite(Date.parse(body[field]))) {
      sendError(response, 400, 'Campaign dates must be valid date strings.');
      return false;
    }
  }

  return true;
}

function validCampaignId(id) {
  return mongoose.isObjectIdOrHexString(id);
}

export async function createCampaign(request, response) {
  const body = request.body;
  if (!validateBody(response, body, CREATE_FIELDS, ['name', 'type'])) return;

  try {
    const campaign = new Campaign({ ...body, owner: request.user.sub });
    await campaign.save();

    return response.status(201).json({
      status: 'success',
      data: { campaign: safeCampaign(campaign) },
    });
  } catch (error) {
    throw handleCampaignError(error);
  }
}

export async function getCampaigns(request, response) {
  const query = request.query;
  const queryFields = Object.keys(query);
  if (queryFields.some(field => !LIST_QUERY_FIELDS.has(field))
      || queryFields.some(field => typeof query[field] !== 'string')) {
    return sendError(response, 400, 'Campaign list query parameters are invalid.');
  }

  const page = parsePositiveInteger(query.page, 1);
  const limit = parsePositiveInteger(query.limit, 10);
  if (page === null || limit === null || limit > 100) {
    return sendError(response, 400, 'Campaign list query parameters are invalid.');
  }

  const skip = (page - 1) * limit;
  if (!Number.isSafeInteger(skip)) {
    return sendError(response, 400, 'Campaign list query parameters are invalid.');
  }

  try {
    const [campaigns, total] = await Promise.all([
      Campaign.find().select(CAMPAIGN_FIELDS).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Campaign.countDocuments(),
    ]);

    return response.status(200).json({
      data: campaigns.map(safeCampaign),
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) {
    throw handleCampaignError(error);
  }
}

export async function getCampaignById(request, response) {
  if (!validCampaignId(request.params.id)) {
    return sendError(response, 400, 'Campaign ID is invalid.');
  }

  try {
    const campaign = await Campaign.findById(request.params.id).select(CAMPAIGN_FIELDS);
    if (!campaign) return sendError(response, 404, 'Campaign was not found.');

    return response.status(200).json({ status: 'success', data: { campaign: safeCampaign(campaign) } });
  } catch (error) {
    throw handleCampaignError(error);
  }
}

export async function updateCampaign(request, response) {
  if (!validCampaignId(request.params.id)) {
    return sendError(response, 400, 'Campaign ID is invalid.');
  }
  if (!validateBody(response, request.body, UPDATE_FIELDS)) return;

  try {
    const campaign = await Campaign.findById(request.params.id);
    if (!campaign) return sendError(response, 404, 'Campaign was not found.');

    const startDate = Object.hasOwn(request.body, 'startDate') ? request.body.startDate : campaign.startDate;
    const endDate = Object.hasOwn(request.body, 'endDate') ? request.body.endDate : campaign.endDate;
    if (startDate && endDate && new Date(endDate) < new Date(startDate)) {
      return sendError(response, 400, 'Campaign end date cannot be earlier than its start date.');
    }

    for (const field of Object.keys(request.body)) campaign[field] = request.body[field];
    await campaign.save();

    return response.status(200).json({ status: 'success', data: { campaign: safeCampaign(campaign) } });
  } catch (error) {
    throw handleCampaignError(error);
  }
}

export async function deleteCampaign(request, response) {
  if (!validCampaignId(request.params.id)) {
    return sendError(response, 400, 'Campaign ID is invalid.');
  }

  try {
    const campaign = await Campaign.findById(request.params.id);
    if (!campaign) return sendError(response, 404, 'Campaign was not found.');

    await campaign.deleteOne();
    return response.status(200).json({ status: 'success', message: 'Campaign deleted successfully.' });
  } catch (error) {
    throw handleCampaignError(error);
  }
}
