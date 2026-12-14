import mongoose from 'mongoose';
import Campaign from '../models/Campaign.js';
import CampaignAccount from '../models/CampaignAccount.js';
import Company from '../models/Company.js';
import { normalizeControllerError } from '../utils/applicationError.js';

const COMPANY_FIELDS = '_id name website industry companySize location description intentScore owner createdAt updatedAt';
const PAGE_QUERY_FIELDS = new Set(['page', 'limit']);

function sendError(response, status, message) {
  return response.status(status).json({ status: 'error', message });
}

function safeCompany(company) {
  return {
    _id: company._id,
    name: company.name,
    website: company.website ?? null,
    industry: company.industry ?? null,
    companySize: company.companySize ?? null,
    location: company.location ?? null,
    description: company.description ?? null,
    intentScore: company.intentScore,
    owner: company.owner ?? null,
    createdAt: company.createdAt,
    updatedAt: company.updatedAt,
  };
}

function validId(value) {
  return mongoose.isObjectIdOrHexString(value);
}

function parsePositiveInteger(value, defaultValue) {
  if (value === undefined) return defaultValue;
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return null;

  const parsedValue = Number(value);
  return Number.isSafeInteger(parsedValue) && parsedValue > 0 ? parsedValue : null;
}

function handleError(error) {
  return normalizeControllerError(error, {
    validationMessage: 'Campaign account request is invalid.',
    unexpectedMessage: 'An unexpected error occurred while managing campaign targets.',
  });
}

function getCompanyIdsBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  if (Object.keys(body).length !== 1 || !Object.hasOwn(body, 'companyIds')) return null;
  if (!Array.isArray(body.companyIds) || body.companyIds.length === 0) return null;
  if (!body.companyIds.every(id => typeof id === 'string' && validId(id))) return null;
  return [...new Set(body.companyIds.map(id => id.toLowerCase()))];
}

export async function addCampaignAccounts(request, response) {
  const { campaignId } = request.params;
  if (!validId(campaignId)) return sendError(response, 400, 'Campaign ID is invalid.');

  const companyIds = getCompanyIdsBody(request.body);
  if (!companyIds) {
    return sendError(response, 400, 'Provide a non-empty companyIds array containing valid Company IDs only.');
  }
  if (!validId(request.user?.sub)) {
    return sendError(response, 401, 'Authenticated user identity is invalid.');
  }

  try {
    const campaignExists = await Campaign.exists({ _id: campaignId });
    if (!campaignExists) return sendError(response, 404, 'Campaign was not found.');

    const companies = await Company.find({ _id: { $in: companyIds } }).select('_id');
    if (companies.length !== companyIds.length) {
      return sendError(response, 404, 'One or more Companies were not found. No targets were added.');
    }

    const added = [];
    const alreadyExisting = [];
    for (const companyId of companyIds) {
      try {
        const result = await CampaignAccount.updateOne(
          { campaign: campaignId, company: companyId },
          { $setOnInsert: { addedBy: request.user.sub } },
          { upsert: true, runValidators: true },
        );
        if (result.upsertedCount > 0) added.push(companyId);
        else alreadyExisting.push(companyId);
      } catch (error) {
        // A simultaneous request can win the unique-index race; treat that
        // relationship as already present instead of failing the whole request.
        if (error.code === 11000) alreadyExisting.push(companyId);
        else throw error;
      }
    }

    return response.status(200).json({
      status: 'success',
      data: { added, alreadyExisting },
    });
  } catch (error) {
    throw handleError(error);
  }
}

export async function getCampaignAccounts(request, response) {
  const { campaignId } = request.params;
  if (!validId(campaignId)) return sendError(response, 400, 'Campaign ID is invalid.');

  const query = request.query;
  const queryFields = Object.keys(query);
  if (queryFields.some(field => !PAGE_QUERY_FIELDS.has(field))
      || queryFields.some(field => typeof query[field] !== 'string')) {
    return sendError(response, 400, 'Campaign target pagination parameters are invalid.');
  }

  const page = parsePositiveInteger(query.page, 1);
  const limit = parsePositiveInteger(query.limit, 10);
  if (page === null || limit === null || limit > 100) {
    return sendError(response, 400, 'Campaign target pagination parameters are invalid.');
  }
  const skip = (page - 1) * limit;
  if (!Number.isSafeInteger(skip)) {
    return sendError(response, 400, 'Campaign target pagination parameters are invalid.');
  }

  try {
    const campaignExists = await Campaign.exists({ _id: campaignId });
    if (!campaignExists) return sendError(response, 404, 'Campaign was not found.');

    const [targets, total] = await Promise.all([
      CampaignAccount.find({ campaign: campaignId })
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .populate({ path: 'company', select: COMPANY_FIELDS }),
      CampaignAccount.countDocuments({ campaign: campaignId }),
    ]);

    return response.status(200).json({
      data: targets.filter(target => target.company).map(target => safeCompany(target.company)),
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) {
    throw handleError(error);
  }
}

export async function removeCampaignAccount(request, response) {
  const { campaignId, companyId } = request.params;
  if (!validId(campaignId)) return sendError(response, 400, 'Campaign ID is invalid.');
  if (!validId(companyId)) return sendError(response, 400, 'Company ID is invalid.');

  try {
    const campaignExists = await Campaign.exists({ _id: campaignId });
    if (!campaignExists) return sendError(response, 404, 'Campaign was not found.');

    const companyExists = await Company.exists({ _id: companyId });
    if (!companyExists) return sendError(response, 404, 'Company was not found.');

    const relationship = await CampaignAccount.findOneAndDelete({ campaign: campaignId, company: companyId });
    if (!relationship) return sendError(response, 404, 'Campaign target relationship was not found.');

    return response.status(200).json({ status: 'success', message: 'Campaign target removed successfully.' });
  } catch (error) {
    throw handleError(error);
  }
}
