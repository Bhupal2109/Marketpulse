export const INTENT_POINTS_BY_EVENT = Object.freeze({
  homepage_visit: 5,
  product_page_visit: 10,
  pricing_page_visit: 20,
  brochure_download: 15,
  contact_form_submission: 30,
  repeat_visit: 10,
});

export const INTENT_SCORE_THRESHOLDS = Object.freeze({
  medium: 40,
  high: 70,
  max: 100,
});

export function classifyIntentScore(score) {
  if (typeof score !== 'number' || !Number.isFinite(score)) {
    throw new TypeError('Intent score must be a finite number.');
  }
  if (score < 0 || score > INTENT_SCORE_THRESHOLDS.max) {
    throw new RangeError('Intent score must be between 0 and 100.');
  }

  if (score < INTENT_SCORE_THRESHOLDS.medium) return 'Low Intent';
  if (score < INTENT_SCORE_THRESHOLDS.high) return 'Medium Intent';
  return 'High Intent';
}

export function calculateIntentScore(activities) {
  if (!Array.isArray(activities)) {
    throw new TypeError('Activities must be provided as an array.');
  }

  const counts = Object.fromEntries(
    Object.keys(INTENT_POINTS_BY_EVENT).map(eventType => [eventType, 0]),
  );

  for (const activity of activities) {
    if (!activity || typeof activity !== 'object' || Array.isArray(activity)
        || typeof activity.eventType !== 'string') {
      throw new TypeError('Each activity must be an object with a string eventType.');
    }
    if (!Object.hasOwn(INTENT_POINTS_BY_EVENT, activity.eventType)) {
      throw new RangeError(`Unsupported activity eventType: ${activity.eventType}.`);
    }

    counts[activity.eventType] += 1;
  }

  const pointsByEventType = Object.fromEntries(
    Object.entries(counts).map(([eventType, count]) => [
      eventType,
      count * INTENT_POINTS_BY_EVENT[eventType],
    ]),
  );
  const rawTotal = Object.values(pointsByEventType).reduce((total, points) => total + points, 0);
  const finalScore = Math.max(0, Math.min(INTENT_SCORE_THRESHOLDS.max, rawTotal));

  return {
    counts,
    pointsByEventType,
    rawTotal,
    finalScore,
    classification: classifyIntentScore(finalScore),
  };
}
