import { getCompanyAnalytics as loadCompanyAnalytics } from '../services/companyAnalyticsService.js';
import { normalizeControllerError } from '../utils/applicationError.js';

const DATE_QUERY_FIELDS = new Set(['startDate', 'endDate']);

function sendError(response, status, message) {
  return response.status(status).json({ status: 'error', message });
}

function parseDate(value) {
  if (typeof value !== 'string' || !value || !Number.isFinite(Date.parse(value))) return null;
  return new Date(value);
}

export async function getCompanyAnalytics(request, response) {
  const query = request.query;
  const queryFields = Object.keys(query);
  if (queryFields.some(field => !DATE_QUERY_FIELDS.has(field))
      || queryFields.some(field => typeof query[field] !== 'string')) {
    return sendError(response, 400, 'Company analytics query parameters are invalid.');
  }

  const startDate = query.startDate === undefined ? undefined : parseDate(query.startDate);
  const endDate = query.endDate === undefined ? undefined : parseDate(query.endDate);
  if ((query.startDate !== undefined && !startDate) || (query.endDate !== undefined && !endDate)
      || (startDate && endDate && startDate > endDate)) {
    return sendError(response, 400, 'Company analytics date range is invalid.');
  }

  try {
    const analytics = await loadCompanyAnalytics({ startDate, endDate });
    return response.status(200).json({ status: 'success', data: { analytics } });
  } catch (error) {
    throw normalizeControllerError(error, {
      unexpectedMessage: 'An unexpected error occurred while retrieving Company analytics.',
    });
  }
}
