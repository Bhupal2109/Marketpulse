import mongoose from 'mongoose';

const leadSchema = new mongoose.Schema(
  {
    firstName: {
      type: String,
      required: [true, 'First name is required.'],
      trim: true,
    },
    lastName: {
      type: String,
      required: [true, 'Last name is required.'],
      trim: true,
    },
    email: {
      type: String,
      required: [true, 'Email is required.'],
      trim: true,
      lowercase: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please enter a valid email address.'],
    },
    phone: {
      type: String,
      trim: true,
    },
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: [true, 'Company is required.'],
      index: true,
    },
    campaign: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Campaign',
      index: true,
    },
    contact: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Contact',
      index: true,
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      index: true,
    },
    source: {
      type: String,
      enum: {
        values: ['website', 'referral', 'social_media', 'email_campaign', 'advertisement', 'other'],
        message: '{VALUE} is not a supported lead source.',
      },
      default: 'other',
    },
    stage: {
      type: String,
      enum: {
        values: ['new', 'contacted', 'qualified', 'proposal', 'converted', 'lost'],
        message: '{VALUE} is not a supported lead stage.',
      },
      default: 'new',
      index: true,
    },
    notes: {
      type: String,
      trim: true,
    },
  },
  { timestamps: true },
);

const Lead = mongoose.model('Lead', leadSchema);

export default Lead;
