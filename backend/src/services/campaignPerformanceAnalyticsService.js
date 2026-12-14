import Activity from '../models/Activity.js';
import Campaign from '../models/Campaign.js';
import CampaignAccount from '../models/CampaignAccount.js';
import Lead from '../models/Lead.js';

const CAMPAIGN_STATUSES = Campaign.schema.path('status').enumValues;

function campaignPerformancePipeline(campaignFilter = {}) {
  return [
    { $match: campaignFilter },
    {
      $lookup: {
        from: CampaignAccount.collection.name,
        let: { campaignId: '$_id' },
        pipeline: [
          { $match: { $expr: { $eq: ['$campaign', '$$campaignId'] } } },
          { $group: { _id: '$company' } },
          {
            $lookup: {
              from: Activity.collection.name,
              let: { targetCompany: '$_id', campaignId: '$$campaignId' },
              pipeline: [
                {
                  $match: {
                    $expr: {
                      $and: [
                        { $eq: ['$company', '$$targetCompany'] },
                        { $eq: ['$campaign', '$$campaignId'] },
                      ],
                    },
                  },
                },
                { $limit: 1 },
                { $project: { _id: 1 } },
              ],
              as: 'matchingActivities',
            },
          },
          {
            $group: {
              _id: null,
              targetedCompanies: { $sum: 1 },
              engagedTargetCompanies: {
                $sum: { $cond: [{ $gt: [{ $size: '$matchingActivities' }, 0] }, 1, 0] },
              },
            },
          },
        ],
        as: 'targetStats',
      },
    },
    {
      $lookup: {
        from: Lead.collection.name,
        let: { campaignId: '$_id' },
        pipeline: [
          { $match: { $expr: { $eq: ['$campaign', '$$campaignId'] } } },
          {
            $group: {
              _id: null,
              attributedLeads: { $sum: 1 },
              convertedAttributedLeads: {
                $sum: { $cond: [{ $eq: ['$stage', 'converted'] }, 1, 0] },
              },
            },
          },
        ],
        as: 'leadStats',
      },
    },
    {
      $project: {
        _id: 1,
        name: 1,
        status: 1,
        budget: 1,
        targetStats: { $arrayElemAt: ['$targetStats', 0] },
        leadStats: { $arrayElemAt: ['$leadStats', 0] },
      },
    },
  ];
}

function mapCampaignPerformance(row) {
  const targetedCompanies = row.targetStats?.targetedCompanies ?? 0;
  const engagedTargetCompanies = row.targetStats?.engagedTargetCompanies ?? 0;
  const attributedLeads = row.leadStats?.attributedLeads ?? 0;
  const convertedAttributedLeads = row.leadStats?.convertedAttributedLeads ?? 0;

  return {
    _id: row._id,
    name: row.name,
    status: row.status,
    budget: row.budget ?? 0,
    targetedCompanies,
    engagedTargetCompanies,
    attributedLeads,
    convertedAttributedLeads,
    conversionRate: attributedLeads === 0
      ? 0
      : Number(((convertedAttributedLeads / attributedLeads) * 100).toFixed(2)),
  };
}

function compareCampaignPerformance(left, right) {
  return right.attributedLeads - left.attributedLeads
    || right.convertedAttributedLeads - left.convertedAttributedLeads
    || right.engagedTargetCompanies - left.engagedTargetCompanies
    || left.name.localeCompare(right.name)
    || String(left._id).localeCompare(String(right._id));
}

export async function getCampaignPerformanceSummary() {
  const [statusRows, campaignRows] = await Promise.all([
    Campaign.aggregate([
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          budget: { $sum: { $ifNull: ['$budget', 0] } },
        },
      },
    ]),
    Campaign.aggregate(campaignPerformancePipeline()),
  ]);

  const campaignsByStatus = Object.fromEntries(CAMPAIGN_STATUSES.map(status => [status, 0]));
  let totalCampaigns = 0;
  let totalBudget = 0;
  for (const row of statusRows) {
    campaignsByStatus[row._id] = row.count;
    totalCampaigns += row.count;
    totalBudget += row.budget;
  }

  const performanceByCampaign = campaignRows
    .map(mapCampaignPerformance)
    .sort(compareCampaignPerformance);

  return {
    totalCampaigns,
    campaignsByStatus,
    activeCampaigns: campaignsByStatus.active,
    totalBudget,
    performanceByCampaign,
  };
}

export async function getCampaignPerformance(campaignId) {
  const [row] = await Campaign.aggregate(campaignPerformancePipeline({ _id: campaignId }));
  return row ? mapCampaignPerformance(row) : null;
}
