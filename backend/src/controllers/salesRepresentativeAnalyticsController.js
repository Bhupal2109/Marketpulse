import mongoose from 'mongoose';
import { getSalesRepresentativePerformance } from '../services/salesRepresentativeAnalyticsService.js';
import { normalizeControllerError } from '../utils/applicationError.js';

const QUERY_FIELDS = new Set(['representativeId', 'startDate', 'endDate']);

function sendError(response, status, message) {
  return response.status(status).json({ status: 'error', message });
}

function parseDate(value) {
  if (typeof value !== 'string' || !value || !Number.isFinite(Date.parse(value))) return null;
  return new Date(value);
}

function normalizedObjectId(value) {
  return new mongoose.Types.ObjectId(value).toString();
}

export async function getSalesRepresentativePerformanceAnalytics(request, response) {
  const query = request.query;
  const queryFields = Object.keys(query);
  if (queryFields.some(field => !QUERY_FIELDS.has(field))
      || queryFields.some(field => typeof query[field] !== 'string')) {
    return sendError(response, 400, 'Sales representative analytics query parameters are invalid.');
  }

  let representativeId;
  if (query.representativeId !== undefined) {
    if (!mongoose.isObjectIdOrHexString(query.representativeId)) {
      return sendError(response, 400, 'Representative ID is invalid.');
    }
    representativeId = normalizedObjectId(query.representativeId);
  }

  if (request.user.role === 'sales_representative') {
    if (!mongoose.isObjectIdOrHexString(request.user.sub)) {
      return sendError(response, 401, 'Authenticated user identity is invalid.');
    }
    const authenticatedRepresentativeId = normalizedObjectId(request.user.sub);
    if (representativeId && representativeId !== authenticatedRepresentativeId) {
      return sendError(response, 403, 'Sales representatives may view only their own performance.');
    }
    representativeId = authenticatedRepresentativeId;
  }

  const startDate = query.startDate === undefined ? undefined : parseDate(query.startDate);
  const endDate = query.endDate === undefined ? undefined : parseDate(query.endDate);
  if ((query.startDate !== undefined && !startDate) || (query.endDate !== undefined && !endDate)
      || (startDate && endDate && startDate > endDate)) {
    return sendError(response, 400, 'Sales representative analytics date range is invalid.');
  }

  try {
    const representatives = await getSalesRepresentativePerformance({
      representativeId,
      startDate,
      endDate,
    });
    if (representativeId && representatives.length === 0) {
      return sendError(response, 404, 'Sales representative was not found.');
    }

    return response.status(200).json({
      status: 'success',
      data: { representatives },
    });
  } catch (error) {
    throw normalizeControllerError(error, {
      unexpectedMessage: 'An unexpected error occurred while retrieving sales representative analytics.',
    });
  }
}
