import Contact from '../models/Contact.js';
import Lead from '../models/Lead.js';
import Task from '../models/Task.js';
import { getCampaignPerformanceSummary } from './campaignPerformanceAnalyticsService.js';
import { getCompanyAnalytics } from './companyAnalyticsService.js';
import { getLeadAnalytics } from './leadAnalyticsService.js';
import { getSalesRepresentativePerformance } from './salesRepresentativeAnalyticsService.js';
import { getTaskVisibilityFilter } from '../utils/taskVisibility.js';

const LEAD_STAGES = Lead.schema.path('stage').enumValues;
const TASK_STATUSES = Task.schema.path('status').enumValues;

function groupedCounts(rows, groups) {
  const counts = Object.fromEntries(groups.map(value => [value, 0]));
  for (const row of rows) counts[row._id] = row.count;
  return counts;
}

async function getVisibleTaskCounts(user) {
  const rows = await Task.aggregate([
    { $match: getTaskVisibilityFilter(user) },
    { $group: { _id: '$status', count: { $sum: 1 } } },
  ]);
  return groupedCounts(rows, TASK_STATUSES);
}

function summarizeSalesRepresentatives(representatives) {
  const leadsByStage = Object.fromEntries(LEAD_STAGES.map(stage => [stage, 0]));
  const tasksByStatus = Object.fromEntries(TASK_STATUSES.map(status => [status, 0]));

  for (const representative of representatives) {
    for (const stage of LEAD_STAGES) {
      leadsByStage[stage] += representative.leadsByStage[stage] ?? 0;
    }
    for (const status of TASK_STATUSES) {
      tasksByStatus[status] += representative.tasksByStatus[status] ?? 0;
    }
  }

  const totalAssignedLeads = Object.values(leadsByStage).reduce((total, count) => total + count, 0);
  const convertedLeads = leadsByStage.converted ?? 0;

  return {
    totalRepresentatives: representatives.length,
    totalAssignedLeads,
    leadsByStage,
    convertedLeads,
    leadConversionRate: totalAssignedLeads === 0
      ? 0
      : Number(((convertedLeads / totalAssignedLeads) * 100).toFixed(2)),
    totalAssignedTasks: Object.values(tasksByStatus).reduce((total, count) => total + count, 0),
    tasksByStatus,
    completedTasks: tasksByStatus.completed ?? 0,
    representatives,
  };
}

async function getAdminDashboardSummary(role) {
  const [
    leadAnalytics,
    companyAnalytics,
    campaignPerformance,
    representatives,
    totalContacts,
    tasksByStatus,
  ] = await Promise.all([
    getLeadAnalytics(),
    getCompanyAnalytics(),
    getCampaignPerformanceSummary(),
    getSalesRepresentativePerformance(),
    Contact.countDocuments(),
    getVisibleTaskCounts({ role: 'admin' }),
  ]);

  return {
    role,
    totalCompanies: companyAnalytics.totalCompanies,
    totalContacts,
    totalLeads: leadAnalytics.totalLeads,
    leadsByStage: leadAnalytics.leadsByStage,
    highIntentCompanies: companyAnalytics.highIntentCompanies,
    activeCampaigns: campaignPerformance.activeCampaigns,
    tasksByStatus,
    leadAnalytics,
    companyAnalytics,
    campaignPerformance,
    salesPerformance: summarizeSalesRepresentatives(representatives),
  };
}

export async function getDashboardSummary(user) {
  switch (user.role) {
    case 'admin':
      return getAdminDashboardSummary(user.role);
    case 'sales_manager': {
      const [representatives, tasksByStatus] = await Promise.all([
        getSalesRepresentativePerformance(),
        getVisibleTaskCounts(user),
      ]);
      return {
        role: user.role,
        tasksByStatus,
        salesPerformance: summarizeSalesRepresentatives(representatives),
      };
    }
    case 'sales_representative': {
      const [representatives, tasksByStatus] = await Promise.all([
        getSalesRepresentativePerformance({ representativeId: user.sub }),
        getVisibleTaskCounts(user),
      ]);
      return {
        role: user.role,
        tasksByStatus,
        salesPerformance: summarizeSalesRepresentatives(representatives),
      };
    }
    case 'marketing_manager': {
      const [companyAnalytics, campaignPerformance, tasksByStatus] = await Promise.all([
        getCompanyAnalytics(),
        getCampaignPerformanceSummary(),
        getVisibleTaskCounts(user),
      ]);
      return { role: user.role, companyAnalytics, campaignPerformance, tasksByStatus };
    }
    default:
      throw new TypeError('Unsupported dashboard role.');
  }
}
