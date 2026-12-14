import { ApiError, apiRequest } from './api.js';

const LEAD_STAGES = ['new', 'contacted', 'qualified', 'proposal', 'converted', 'lost'];
const TASK_STATUSES = ['pending', 'in_progress', 'completed', 'cancelled'];
const COMPANY_INTENT_LEVELS = ['low', 'medium', 'high', 'unclassified'];

function requireCount(value, label) {
  if (!Number.isFinite(value) || value < 0) {
    throw new ApiError(`The dashboard response did not include a valid ${label}.`, 502);
  }
  return value;
}

function requireCounts(value, label, requiredKeys) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new ApiError(`The dashboard response did not include ${label}.`, 502);
  }

  const entries = Object.entries(value);
  if (entries.length === 0
      || requiredKeys.some(key => !Object.hasOwn(value, key))
      || entries.some(([, count]) => !Number.isFinite(count) || count < 0)) {
    throw new ApiError(`The dashboard response did not include valid ${label}.`, 502);
  }
  return value;
}

function requireAnalytics(response, label) {
  const analytics = response?.data?.analytics;
  if (!analytics || typeof analytics !== 'object' || Array.isArray(analytics)) {
    throw new ApiError(`The ${label} response was incomplete.`, 502);
  }
  return analytics;
}

export async function getDashboardOverview(role, { signal } = {}) {
  const dashboardResponse = await apiRequest('/dashboard/summary', { signal });
  const summary = dashboardResponse?.data?.summary;
  if (!summary || summary.role !== role) {
    throw new ApiError('The dashboard response does not match the signed-in user.', 502);
  }

  const needsCompanyAnalytics = !summary.companyAnalytics;
  const needsCampaignPerformance = !summary.campaignPerformance;
  const hasLeadStages = summary.leadsByStage
    || summary.salesPerformance?.leadsByStage
    || summary.leadAnalytics?.leadsByStage;
  const needsLeadAnalytics = !hasLeadStages;

  const [companyResponse, campaignResponse, leadResponse] = await Promise.all([
    needsCompanyAnalytics ? apiRequest('/companies/analytics', { signal }) : null,
    needsCampaignPerformance ? apiRequest('/campaigns/performance', { signal }) : null,
    needsLeadAnalytics ? apiRequest('/leads/analytics', { signal }) : null,
  ]);

  const companyAnalytics = summary.companyAnalytics
    ?? requireAnalytics(companyResponse, 'Company analytics');
  const campaignPerformance = summary.campaignPerformance
    ?? requireAnalytics(campaignResponse, 'Campaign performance');
  const leadAnalytics = summary.leadAnalytics
    ?? (leadResponse ? requireAnalytics(leadResponse, 'Lead analytics') : null);

  const totalCompanies = requireCount(
    summary.totalCompanies ?? companyAnalytics.totalCompanies,
    'company total',
  );
  const highIntentCompanies = requireCount(
    summary.highIntentCompanies ?? companyAnalytics.highIntentCompanies,
    'high-intent company total',
  );
  const activeCampaigns = requireCount(
    summary.activeCampaigns ?? campaignPerformance.activeCampaigns,
    'active campaign total',
  );
  const tasksByStatus = requireCounts(summary.tasksByStatus, 'task status counts', TASK_STATUSES);
  const leadsByStage = requireCounts(
    summary.leadsByStage
      ?? summary.salesPerformance?.leadsByStage
      ?? leadAnalytics?.leadsByStage,
    'lead stage counts',
    LEAD_STAGES,
  );
  const totalLeads = requireCount(
    summary.totalLeads
      ?? summary.salesPerformance?.totalAssignedLeads
      ?? leadAnalytics?.totalLeads,
    'lead total',
  );
  const companiesByIntentLevel = requireCounts(
    companyAnalytics.companiesByIntentLevel,
    'company intent counts',
    COMPANY_INTENT_LEVELS,
  );
  const stagedLeadTotal = Object.values(leadsByStage).reduce((sum, count) => sum + count, 0);
  const intentCompanyTotal = Object.values(companiesByIntentLevel).reduce((sum, count) => sum + count, 0);
  if (stagedLeadTotal !== totalLeads || intentCompanyTotal !== totalCompanies) {
    throw new ApiError('The dashboard analytics totals do not match their breakdowns.', 502);
  }
  const campaigns = campaignPerformance.performanceByCampaign;
  if (!Array.isArray(campaigns) || campaigns.some(campaign => (
    !campaign
    || typeof campaign._id !== 'string'
    || typeof campaign.name !== 'string'
    || typeof campaign.status !== 'string'
    || !Number.isFinite(campaign.attributedLeads)
    || !Number.isFinite(campaign.conversionRate)
  ))) {
    throw new ApiError('The campaign performance response was incomplete.', 502);
  }

  return {
    role,
    totalCompanies,
    totalLeads,
    leadCountLabel: summary.totalLeads === undefined && summary.salesPerformance
      ? 'Assigned leads'
      : 'Total leads',
    highIntentCompanies,
    activeCampaigns,
    tasksByStatus,
    leadsByStage,
    companiesByIntentLevel,
    campaigns,
  };
}
