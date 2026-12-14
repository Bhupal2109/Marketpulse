import Lead from '../models/Lead.js';

const LEAD_STAGES = Lead.schema.path('stage').enumValues;
const LEAD_SOURCES = Lead.schema.path('source').enumValues;

function groupedCounts(rows, groups) {
  const counts = Object.fromEntries(groups.map(value => [value, 0]));
  for (const row of rows) counts[row._id] = row.count;
  return counts;
}

export async function getLeadAnalytics({ startDate, endDate } = {}) {
  const filter = {};
  if (startDate || endDate) {
    filter.createdAt = {};
    if (startDate) filter.createdAt.$gte = startDate;
    if (endDate) filter.createdAt.$lte = endDate;
  }

  const [totalLeads, stageRows, sourceRows, timeRows] = await Promise.all([
    Lead.countDocuments(filter),
    Lead.aggregate([
      { $match: filter },
      { $group: { _id: '$stage', count: { $sum: 1 } } },
    ]),
    Lead.aggregate([
      { $match: filter },
      { $group: { _id: '$source', count: { $sum: 1 } } },
    ]),
    Lead.aggregate([
      { $match: filter },
      {
        $group: {
          _id: {
            $dateToString: {
              format: '%Y-%m-%d',
              date: '$createdAt',
              timezone: 'UTC',
            },
          },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
  ]);

  const leadsByStage = groupedCounts(stageRows, LEAD_STAGES);
  const totalConvertedLeads = leadsByStage.converted ?? 0;

  return {
    totalLeads,
    leadsByStage,
    leadsBySource: groupedCounts(sourceRows, LEAD_SOURCES),
    leadsOverTime: timeRows.map(row => ({ date: row._id, count: row.count })),
    totalConvertedLeads,
    conversionRate: totalLeads === 0
      ? 0
      : Number(((totalConvertedLeads / totalLeads) * 100).toFixed(2)),
  };
}
