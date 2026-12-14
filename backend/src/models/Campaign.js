import mongoose from 'mongoose';

const CAMPAIGN_TYPES = ['email', 'social_media', 'paid_ads', 'webinar', 'event', 'content', 'other'];
const CAMPAIGN_STATUSES = ['draft', 'active', 'paused', 'completed'];

const campaignSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Campaign name is required.'],
      trim: true,
    },
    description: {
      type: String,
      trim: true,
    },
    type: {
      type: String,
      required: [true, 'Campaign type is required.'],
      enum: {
        values: CAMPAIGN_TYPES,
        message: '{VALUE} is not a supported campaign type.',
      },
    },
    budget: {
      type: Number,
      default: 0,
      min: [0, 'Campaign budget cannot be negative.'],
    },
    status: {
      type: String,
      enum: {
        values: CAMPAIGN_STATUSES,
        message: '{VALUE} is not a supported campaign status.',
      },
      default: 'draft',
    },
    startDate: {
      type: Date,
    },
    endDate: {
      type: Date,
      validate: {
        validator(endDate) {
          return !endDate || !this.startDate || endDate >= this.startDate;
        },
        message: 'Campaign end date cannot be earlier than its start date.',
      },
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Campaign owner is required.'],
      index: true,
    },
  },
  { timestamps: true },
);

const Campaign = mongoose.model('Campaign', campaignSchema);

export default Campaign;
