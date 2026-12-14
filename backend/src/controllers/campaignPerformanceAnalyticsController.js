import { getCampaignPerformanceSummary } from '../services/campaignPerformanceAnalyticsService.js';
import { normalizeControllerError } from '../utils/applicationError.js';

function sendError(response, status, message) {
  return response.status(status).json({ status: 'error', message });
}

export async function getCampaignPerformanceAnalytics(request, response) {
  if (Object.keys(request.query).length) {
    return sendError(response, 400, 'Campaign performance query parameters are not supported.');
  }

  try {
    const analytics = await getCampaignPerformanceSummary();
    return response.status(200).json({ status: 'success', data: { analytics } });
  } catch (error) {
    throw normalizeControllerError(error, {
      unexpectedMessage: 'An unexpected error occurred while retrieving campaign performance analytics.',
    });
  }
}
