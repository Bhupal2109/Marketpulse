import mongoose from 'mongoose';

const campaignAccountSchema = new mongoose.Schema(
  {
    campaign: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Campaign',
      required: [true, 'Campaign is required.'],
    },
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: [true, 'Company is required.'],
    },
    addedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User who added the target is required.'],
    },
  },
  { timestamps: true },
);

// The compound index also supports campaign-only lookups; the separate company
// index supports reverse lookups from a Company to its target campaigns.
campaignAccountSchema.index({ campaign: 1, company: 1 }, { unique: true });
campaignAccountSchema.index({ company: 1 });

const CampaignAccount = mongoose.model('CampaignAccount', campaignAccountSchema);

export default CampaignAccount;
