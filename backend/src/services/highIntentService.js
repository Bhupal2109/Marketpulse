import Company from '../models/Company.js';
import { INTENT_SCORE_THRESHOLDS } from './intentScoringService.js';

export const HIGH_INTENT_THRESHOLD = INTENT_SCORE_THRESHOLDS.high;

const SAFE_COMPANY_FIELDS = '_id name website industry companySize location description intentScore owner createdAt updatedAt';
const HIGH_INTENT_FILTER = Object.freeze({ intentScore: { $gte: HIGH_INTENT_THRESHOLD } });

export async function getHighIntentCompanies({ page, limit }) {
  const skip = (page - 1) * limit;
  const [companies, total] = await Promise.all([
    Company.find(HIGH_INTENT_FILTER)
      .select(SAFE_COMPANY_FIELDS)
      .sort({ intentScore: -1, _id: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Company.countDocuments(HIGH_INTENT_FILTER),
  ]);

  return {
    companies,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
}
