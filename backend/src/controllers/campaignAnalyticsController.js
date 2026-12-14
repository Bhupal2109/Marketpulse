import mongoose from 'mongoose';
import Campaign from '../models/Campaign.js';
import { getCampaignPerformance } from '../services/campaignPerformanceAnalyticsService.js';
import { normalizeControllerError } from '../utils/applicationError.js';

function sendError(response, status, message) {
  return response.status(status).json({ status: 'error', message });
}

export async function getCampaignAnalytics(request, response) {
  const { id } = request.params;
  if (!mongoose.isObjectIdOrHexString(id)) {
    return sendError(response, 400, 'Campaign ID is invalid.');
  }

  try {
    const campaign = await Campaign.findById(id).select('_id name budget');
    if (!campaign) return sendError(response, 404, 'Campaign was not found.');

    const performance = await getCampaignPerformance(campaign._id);
    if (!performance) return sendError(response, 404, 'Campaign was not found.');

    return response.status(200).json({
      status: 'success',
      data: {
        campaign: {
          _id: campaign._id,
          name: campaign.name,
          budget: campaign.budget,
        },
        analytics: {
          totalTargetedCompanies: performance.targetedCompanies,
          engagedTargetedCompanies: performance.engagedTargetCompanies,
          totalLeadsGenerated: performance.attributedLeads,
          totalConvertedLeads: performance.convertedAttributedLeads,
          leadConversionRate: performance.conversionRate,
          budget: campaign.budget,
        },
      },
    });
  } catch (error) {
    throw normalizeControllerError(error, {
      unexpectedMessage: 'An unexpected error occurred while retrieving campaign analytics.',
    });
  }
}
