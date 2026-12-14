import mongoose from 'mongoose';

const activitySchema = new mongoose.Schema(
  {
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      index: true,
    },
    campaign: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Campaign',
      index: true,
    },
    visitorId: {
      type: String,
      trim: true,
      index: true,
    },
    eventType: {
      type: String,
      required: [true, 'Event type is required.'],
      enum: {
        values: [
          'homepage_visit',
          'product_page_visit',
          'pricing_page_visit',
          'brochure_download',
          'contact_form_submission',
          'repeat_visit',
        ],
        message: '{VALUE} is not a supported activity event type.',
      },
      index: true,
    },
    visitedPage: {
      type: String,
      required: [true, 'Visited page is required.'],
      trim: true,
    },
    sessionId: {
      type: String,
      required: [true, 'Session ID is required.'],
      trim: true,
      index: true,
    },
    occurredAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({}),
    },
  },
  { timestamps: true },
);

activitySchema.pre('validate', function requireCompanyOrVisitor() {
  if (!this.company && !this.visitorId) {
    this.invalidate('visitorId', 'Either a company or visitor ID is required.');
  }
});

const Activity = mongoose.model('Activity', activitySchema);

export default Activity;
