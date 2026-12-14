import Company from '../models/Company.js';
import { INTENT_SCORE_THRESHOLDS } from './intentScoringService.js';

function companyIntentGroups(rows) {
  const counts = { low: 0, medium: 0, high: 0, unclassified: 0 };
  for (const row of rows) {
    if (row._id === 0) counts.low = row.count;
    else if (row._id === INTENT_SCORE_THRESHOLDS.medium) counts.medium = row.count;
    else if (row._id === INTENT_SCORE_THRESHOLDS.high) counts.high = row.count;
    else counts.unclassified = row.count;
  }
  return counts;
}

export async function getCompanyAnalytics({ startDate, endDate } = {}) {
  const creationFilter = {};
  if (startDate || endDate) {
    creationFilter.createdAt = {};
    if (startDate) creationFilter.createdAt.$gte = startDate;
    if (endDate) creationFilter.createdAt.$lte = endDate;
  }

  const [
    totalCompanies,
    industryRows,
    sizeRows,
    intentRows,
    highIntentCompanies,
    creationRows,
  ] = await Promise.all([
    Company.countDocuments(creationFilter),
    Company.aggregate([
      { $match: creationFilter },
      { $group: { _id: '$industry', count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]),
    Company.aggregate([
      { $match: creationFilter },
      { $group: { _id: '$companySize', count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]),
    Company.aggregate([
      {
        $bucket: {
          groupBy: { $ifNull: ['$intentScore', 0] },
          boundaries: [
            0,
            INTENT_SCORE_THRESHOLDS.medium,
            INTENT_SCORE_THRESHOLDS.high,
            INTENT_SCORE_THRESHOLDS.max + 1,
          ],
          default: 'unclassified',
          output: { count: { $sum: 1 } },
        },
      },
    ]),
    Company.countDocuments({ intentScore: { $gte: INTENT_SCORE_THRESHOLDS.high } }),
    Company.aggregate([
      { $match: creationFilter },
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

  return {
    totalCompanies,
    companiesByIndustry: industryRows.map(row => ({ industry: row._id ?? null, count: row.count })),
    companiesBySize: sizeRows.map(row => ({ companySize: row._id ?? null, count: row.count })),
    companiesByIntentLevel: companyIntentGroups(intentRows),
    highIntentCompanies,
    companiesCreatedOverTime: creationRows.map(row => ({ date: row._id, count: row.count })),
  };
}
