import mongoose from 'mongoose';
import Company from '../models/Company.js';
import { getHighIntentCompanies } from '../services/highIntentService.js';
import { normalizeControllerError } from '../utils/applicationError.js';

const COMPANY_FIELDS = '_id name website industry companySize location description intentScore owner createdAt updatedAt';
const CREATE_FIELDS = new Set(['name', 'website', 'industry', 'companySize', 'location', 'description', 'intentScore']);
const UPDATE_FIELDS = new Set(['name', 'website', 'industry', 'companySize', 'location', 'description']);
const LIST_QUERY_FIELDS = new Set(['search', 'industry', 'companySize', 'sortBy', 'sortOrder', 'page', 'limit']);
const SORT_FIELDS = Object.freeze({
  name: 'name',
  createdAt: 'createdAt',
  intentScore: 'intentScore',
});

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

function handleCompanyError(error) {
  return normalizeControllerError(error, {
    validationMessage: 'Company data is invalid.',
    unexpectedMessage: 'An unexpected error occurred while managing companies.',
  });
}

function hasOnlyFields(body, allowedFields) {
  return Object.keys(body).every(field => allowedFields.has(field));
}

function isValidCompanyId(id) {
  return mongoose.isObjectIdOrHexString(id);
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parsePositiveInteger(value, defaultValue) {
  if (value === undefined) return defaultValue;
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return null;

  const parsedValue = Number(value);
  return Number.isSafeInteger(parsedValue) && parsedValue > 0 ? parsedValue : null;
}

function invalidListQuery(response) {
  return sendError(response, 400, 'Company list query parameters are invalid.');
}

export async function createCompany(request, response) {
  const body = request.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return sendError(response, 400, 'A JSON object is required.');
  }
  if (!Object.keys(body).length || !hasOnlyFields(body, CREATE_FIELDS)) {
    return sendError(response, 400, 'Company fields are missing or unsupported.');
  }
  if (typeof body.name !== 'string' || !body.name.trim()) {
    return sendError(response, 400, 'Company name is required.');
  }

  try {
    const company = new Company({
      ...body,
      owner: request.user.sub,
    });
    await company.save();

    return response.status(201).json({
      status: 'success',
      data: { company: safeCompany(company) },
    });
  } catch (error) {
    throw handleCompanyError(error);
  }
}

export async function getCompanies(request, response) {
  const query = request.query;
  const queryFields = Object.keys(query);
  if (queryFields.some(field => !LIST_QUERY_FIELDS.has(field))) {
    return invalidListQuery(response);
  }
  if (queryFields.some(field => typeof query[field] !== 'string')) {
    return invalidListQuery(response);
  }

  const filter = {};
  const search = query.search?.trim();
  if (search) {
    filter.name = { $regex: new RegExp(escapeRegex(search), 'i') };
  }

  for (const field of ['industry', 'companySize']) {
    if (Object.hasOwn(query, field)) {
      const value = query[field].trim();
      if (!value) return invalidListQuery(response);
      filter[field] = value;
    }
  }

  const sortBy = query.sortBy ?? 'createdAt';
  const sortOrder = query.sortOrder ?? 'desc';
  if (!Object.hasOwn(SORT_FIELDS, sortBy) || !['asc', 'desc'].includes(sortOrder)) {
    return invalidListQuery(response);
  }

  const page = parsePositiveInteger(query.page, 1);
  const limit = parsePositiveInteger(query.limit, 10);
  if (page === null || limit === null || limit > 100) {
    return invalidListQuery(response);
  }

  const skip = (page - 1) * limit;
  if (!Number.isSafeInteger(skip)) {
    return invalidListQuery(response);
  }

  const sortDirection = sortOrder === 'asc' ? 1 : -1;
  const sort = { [SORT_FIELDS[sortBy]]: sortDirection };

  try {
    const [companies, total] = await Promise.all([
      Company.find(filter)
        .select(COMPANY_FIELDS)
        .sort(sort)
        .skip(skip)
        .limit(limit),
      Company.countDocuments(filter),
    ]);

    return response.status(200).json({
      data: companies.map(safeCompany),
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    throw handleCompanyError(error);
  }
}

export async function getHighIntentCompaniesController(request, response) {
  const query = request.query;
  const queryFields = Object.keys(query);
  if (queryFields.some(field => !['page', 'limit'].includes(field))
      || queryFields.some(field => typeof query[field] !== 'string')) {
    return invalidListQuery(response);
  }

  const page = parsePositiveInteger(query.page, 1);
  const limit = parsePositiveInteger(query.limit, 10);
  if (page === null || limit === null || limit > 100) {
    return invalidListQuery(response);
  }

  const skip = (page - 1) * limit;
  if (!Number.isSafeInteger(skip)) {
    return invalidListQuery(response);
  }

  try {
    const result = await getHighIntentCompanies({ page, limit });
    return response.status(200).json({
      data: result.companies,
      pagination: result.pagination,
    });
  } catch (error) {
    throw handleCompanyError(error);
  }
}

export async function getCompanyById(request, response) {
  if (!isValidCompanyId(request.params.id)) {
    return sendError(response, 400, 'Company ID is invalid.');
  }

  try {
    const company = await Company.findById(request.params.id).select(COMPANY_FIELDS);
    if (!company) {
      return sendError(response, 404, 'Company was not found.');
    }

    return response.status(200).json({
      status: 'success',
      data: { company: safeCompany(company) },
    });
  } catch (error) {
    throw handleCompanyError(error);
  }
}

export async function updateCompany(request, response) {
  if (!isValidCompanyId(request.params.id)) {
    return sendError(response, 400, 'Company ID is invalid.');
  }

  const body = request.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return sendError(response, 400, 'A JSON object is required.');
  }
  const fields = Object.keys(body);
  if (!fields.length || !hasOnlyFields(body, UPDATE_FIELDS)) {
    return sendError(response, 400, 'Company update fields are missing or unsupported.');
  }

  try {
    const company = await Company.findById(request.params.id);
    if (!company) {
      return sendError(response, 404, 'Company was not found.');
    }

    for (const field of fields) {
      company[field] = body[field];
    }
    await company.save();

    return response.status(200).json({
      status: 'success',
      data: { company: safeCompany(company) },
    });
  } catch (error) {
    throw handleCompanyError(error);
  }
}

export async function deleteCompany(request, response) {
  if (!isValidCompanyId(request.params.id)) {
    return sendError(response, 400, 'Company ID is invalid.');
  }

  try {
    const company = await Company.findById(request.params.id);
    if (!company) {
      return sendError(response, 404, 'Company was not found.');
    }

    await company.deleteOne();
    return response.status(200).json({
      status: 'success',
      message: 'Company deleted successfully.',
    });
  } catch (error) {
    throw handleCompanyError(error);
  }
}
