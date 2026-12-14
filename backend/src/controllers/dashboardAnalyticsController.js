import mongoose from 'mongoose';
import { getDashboardSummary as loadDashboardSummary } from '../services/dashboardAnalyticsService.js';
import { normalizeControllerError } from '../utils/applicationError.js';

function sendError(response, status, message) {
  return response.status(status).json({ status: 'error', message });
}

export async function getDashboardSummary(request, response) {
  if (!mongoose.isObjectIdOrHexString(request.user?.sub)) {
    return sendError(response, 401, 'Authenticated user identity is invalid.');
  }

  try {
    const summary = await loadDashboardSummary(request.user);
    return response.status(200).json({ status: 'success', data: { summary } });
  } catch (error) {
    throw normalizeControllerError(error, {
      unexpectedMessage: 'An unexpected error occurred while retrieving dashboard analytics.',
    });
  }
}
