import Activity from '../models/Activity.js';
import Company from '../models/Company.js';
import { calculateIntentScore } from './intentScoringService.js';

export async function recalculateCompanyIntentScore(companyId) {
  const activities = await Activity.find({ company: companyId }).select('eventType');
  const scoreBreakdown = calculateIntentScore(activities);
  const company = await Company.findById(companyId);

  if (!company) {
    throw new Error('Company no longer exists.');
  }

  company.intentScore = scoreBreakdown.finalScore;
  await company.save();

  return scoreBreakdown;
}
