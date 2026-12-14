import Activity from '../models/Activity.js';
import Campaign from '../models/Campaign.js';
import Lead from '../models/Lead.js';
import Task from '../models/Task.js';
import User from '../models/User.js';

const text = options => ({ type: 'string', ...options });
const email = options => text({ format: 'email', trim: true, maxLength: 254, ...options });
const objectId = options => text({ format: 'objectId', ...options });
const trimmedObjectId = options => objectId({ trim: true, ...options });
const dateString = options => text({ format: 'date', trim: true, ...options });
const number = options => ({ type: 'number', ...options });
const queryInteger = options => ({ type: 'queryInteger', min: 1, max: Number.MAX_SAFE_INTEGER, ...options });
const array = (items, options) => ({ type: 'array', items, ...options });
const optionalFields = fields => Object.fromEntries(
  Object.entries(fields).map(([field, schema]) => {
    const optionalSchema = { ...schema };
    delete optionalSchema.required;
    return [field, optionalSchema];
  }),
);

function object(fields, options = {}) {
  return {
    type: 'object',
    fields,
    required: true,
    allowUnknown: false,
    ...options,
  };
}

const emptyObject = () => object({});
const optionalEmptyBody = () => object({}, { required: false });
const pageFields = () => ({
  page: queryInteger(),
  limit: queryInteger({ max: 100 }),
});
const idParams = () => object({ id: objectId({ required: true }) });
const noQuery = () => ({ query: emptyObject() });
const noBody = () => ({ body: optionalEmptyBody() });
const dateRangeRefinements = [{
  path: 'query.endDate',
  validate(query) {
    if (query.startDate && query.endDate && Date.parse(query.startDate) > Date.parse(query.endDate)) {
      return 'must be on or after startDate.';
    }
    return null;
  },
}];
const dateRangeQuery = () => object({
  startDate: dateString(),
  endDate: dateString(),
}, { refinements: dateRangeRefinements });

const companyCreateFields = {
  name: text({ required: true, minLength: 1, maxLength: 200, trim: true }),
  website: text({ maxLength: 2048 }),
  industry: text({ maxLength: 120 }),
  companySize: text({ maxLength: 64 }),
  location: text({ maxLength: 200 }),
  description: text({ maxLength: 5000 }),
  intentScore: number({ min: 0, max: 100 }),
};
const companyUpdateFields = optionalFields(companyCreateFields);
delete companyUpdateFields.intentScore;

const contactFields = {
  firstName: text({ required: true, minLength: 1, maxLength: 120, trim: true }),
  lastName: text({ required: true, minLength: 1, maxLength: 120, trim: true }),
  email: email({ required: true }),
  phone: text({ maxLength: 64 }),
  jobTitle: text({ maxLength: 150 }),
  company: trimmedObjectId({ required: true }),
};

const leadFields = {
  firstName: text({ required: true, minLength: 1, maxLength: 120, trim: true }),
  lastName: text({ required: true, minLength: 1, maxLength: 120, trim: true }),
  email: email({ required: true }),
  phone: text({ maxLength: 64 }),
  company: trimmedObjectId({ required: true }),
  campaign: trimmedObjectId(),
  contact: trimmedObjectId(),
  source: text({ enum: Lead.schema.path('source').enumValues }),
  stage: text({ enum: Lead.schema.path('stage').enumValues }),
  notes: text({ maxLength: 5000 }),
};
const leadUpdateFields = {
  ...optionalFields(leadFields),
  campaign: trimmedObjectId({ nullable: true }),
  contact: trimmedObjectId({ nullable: true }),
};

const campaignFields = {
  name: text({ required: true, minLength: 1, maxLength: 200, trim: true }),
  description: text({ maxLength: 5000 }),
  type: text({ required: true, enum: Campaign.schema.path('type').enumValues }),
  budget: number({ min: 0 }),
  status: text({ enum: Campaign.schema.path('status').enumValues }),
  startDate: dateString({ nullable: true }),
  endDate: dateString({ nullable: true }),
};
const campaignUpdateFields = optionalFields(campaignFields);
const campaignUpdateRefinements = [{
  path: 'body.endDate',
  validate(body) {
    if (body.startDate && body.endDate
        && Date.parse(body.endDate) < Date.parse(body.startDate)) {
      return 'must be on or after startDate.';
    }
    return null;
  },
}];

const taskFields = {
  title: text({ required: true, minLength: 1, maxLength: 200, trim: true }),
  description: text({ maxLength: 5000, nullable: true }),
  assignedTo: trimmedObjectId({ required: true }),
  dueDate: dateString({ nullable: true }),
  priority: text({ enum: Task.schema.path('priority').enumValues }),
  status: text({ enum: Task.schema.path('status').enumValues }),
  company: trimmedObjectId({ nullable: true }),
  lead: trimmedObjectId({ nullable: true }),
};
const taskUpdateFields = optionalFields(taskFields);

const activityFields = {
  company: trimmedObjectId(),
  campaign: trimmedObjectId(),
  visitorId: text({ minLength: 1, maxLength: 128, trim: true }),
  eventType: text({ required: true, enum: Activity.schema.path('eventType').enumValues, trim: true }),
  visitedPage: text({ required: true, minLength: 1, maxLength: 2048, trim: true }),
  sessionId: text({ required: true, minLength: 1, maxLength: 128, trim: true }),
  occurredAt: dateString(),
  metadata: object({}, { required: false, allowUnknown: true, maxBytes: 4096 }),
};
const activityBodyRefinements = [{
  path: 'body',
  validate(body) {
    if (!body.company && !body.visitorId) return 'must include a company or visitorId.';
    return null;
  },
}];

const trackingFields = {
  visitorId: text({ required: true, minLength: 1, maxLength: 128, trim: true }),
  eventType: text({ required: true, enum: Activity.schema.path('eventType').enumValues }),
  visitedPage: text({ required: true, minLength: 1, maxLength: 2048, trim: true }),
  sessionId: text({ required: true, minLength: 1, maxLength: 128, trim: true }),
  metadata: object({}, { required: false, allowUnknown: true, maxBytes: 4096 }),
};
const notificationParams = () => idParams();
const notificationListQuery = (includeReadState = true) => object({
  ...pageFields(),
  ...(includeReadState ? { isRead: text({ enum: ['true', 'false'] }) } : {}),
});

export const requestSchemas = {
  register: {
    body: object({
      name: text({ required: true, minLength: 1, maxLength: 120, trim: true }),
      email: email({ required: true }),
      password: text({ required: true, minLength: 8, maxBytes: 72 }),
    }),
  },
  login: {
    body: object({
      email: email({ required: true }),
      password: text({ required: true, minLength: 1, maxBytes: 72 }),
    }),
  },
  profileRead: { ...noQuery(), ...noBody() },
  profileUpdate: {
    body: object({
      name: text({ minLength: 1, maxLength: 120, trim: true }),
      email: email(),
    }, { minProperties: 1 }),
  },
  passwordChange: {
    body: object({
      currentPassword: text({ required: true, minLength: 1, maxBytes: 72 }),
      newPassword: text({ required: true, minLength: 8, maxBytes: 72 }),
      confirmPassword: text({ required: true, minLength: 1, maxBytes: 72 }),
    }, {
      refinements: [{
        path: 'body.confirmPassword',
        validate(body) {
          if (body.newPassword !== body.confirmPassword) return 'must match newPassword.';
          return null;
        },
      }],
    }),
  },
  usersList: { ...noQuery(), ...noBody() },
  userRead: { params: idParams(), ...noQuery(), ...noBody() },
  userUpdate: {
    params: idParams(),
    ...noQuery(),
    body: object({
      name: text({ minLength: 1, maxLength: 120, trim: true }),
      email: email(),
      role: text({ enum: User.schema.path('role').enumValues }),
    }, { minProperties: 1 }),
  },
  userDelete: { params: idParams(), ...noQuery(), ...noBody() },

  companyCreate: { ...noQuery(), body: object(companyCreateFields) },
  companyList: {
    query: object({
      search: text({ maxLength: 200 }),
      industry: text({ minLength: 1, maxLength: 120, trim: true }),
      companySize: text({ minLength: 1, maxLength: 64, trim: true }),
      sortBy: text({ enum: ['name', 'createdAt', 'intentScore'] }),
      sortOrder: text({ enum: ['asc', 'desc'] }),
      ...pageFields(),
    }),
    ...noBody(),
  },
  companyHighIntentList: { query: object(pageFields()), ...noBody() },
  companyAnalytics: { query: dateRangeQuery(), ...noBody() },
  companyRead: { params: idParams(), ...noQuery(), ...noBody() },
  companyUpdate: {
    params: idParams(),
    ...noQuery(),
    body: object(companyUpdateFields, { minProperties: 1 }),
  },
  companyDelete: { params: idParams(), ...noQuery(), ...noBody() },

  contactList: { ...noQuery(), ...noBody() },
  contactCreate: { ...noQuery(), body: object(contactFields) },
  contactRead: { params: idParams(), ...noQuery(), ...noBody() },
  contactUpdate: {
    params: idParams(),
    ...noQuery(),
    body: object({
      ...contactFields,
      firstName: text({ minLength: 1, maxLength: 120, trim: true }),
      lastName: text({ minLength: 1, maxLength: 120, trim: true }),
      email: email(),
      company: trimmedObjectId(),
    }, { minProperties: 1 }),
  },
  contactDelete: { params: idParams(), ...noQuery(), ...noBody() },

  leadList: { ...noQuery(), ...noBody() },
  leadAnalytics: { query: dateRangeQuery(), ...noBody() },
  leadCreate: { ...noQuery(), body: object(leadFields) },
  leadRead: { params: idParams(), ...noQuery(), ...noBody() },
  leadUpdate: {
    params: idParams(),
    ...noQuery(),
    body: object(leadUpdateFields, { minProperties: 1 }),
  },
  leadAssign: {
    params: idParams(),
    ...noQuery(),
    body: object({ owner: trimmedObjectId({ required: true }) }),
  },
  leadStage: {
    params: idParams(),
    ...noQuery(),
    body: object({
      stage: text({ required: true, enum: Lead.schema.path('stage').enumValues }),
    }),
  },
  leadDelete: { params: idParams(), ...noQuery(), ...noBody() },

  activityList: {
    query: object({
      company: trimmedObjectId(),
      visitorId: text({ minLength: 1, maxLength: 128, trim: true }),
      eventType: text({ enum: Activity.schema.path('eventType').enumValues, trim: true }),
      sessionId: text({ minLength: 1, maxLength: 128, trim: true }),
      ...pageFields(),
    }),
    ...noBody(),
  },
  activityCreate: {
    ...noQuery(),
    body: object(activityFields, { refinements: activityBodyRefinements }),
  },
  activityRead: { params: idParams(), ...noQuery(), ...noBody() },

  tracking: {
    body: object(trackingFields),
  },

  campaignCreate: { ...noQuery(), body: object(campaignFields) },
  campaignList: { query: object(pageFields()), ...noBody() },
  campaignPerformance: { ...noQuery(), ...noBody() },
  campaignAnalytics: { params: idParams(), ...noQuery(), ...noBody() },
  campaignRead: { params: idParams(), ...noQuery(), ...noBody() },
  campaignUpdate: {
    params: idParams(),
    ...noQuery(),
    body: object(campaignUpdateFields, {
      minProperties: 1,
      refinements: campaignUpdateRefinements,
    }),
  },
  campaignDelete: { params: idParams(), ...noQuery(), ...noBody() },

  campaignTargetAdd: {
    params: object({ campaignId: objectId({ required: true }) }),
    ...noQuery(),
    body: object({
      companyIds: array(objectId(), { required: true, minItems: 1, maxItems: 100 }),
    }),
  },
  campaignTargetList: {
    params: object({ campaignId: objectId({ required: true }) }),
    query: object(pageFields()),
    ...noBody(),
  },
  campaignTargetRemove: {
    params: object({
      campaignId: objectId({ required: true }),
      companyId: objectId({ required: true }),
    }),
    ...noQuery(),
    ...noBody(),
  },

  taskCreate: { ...noQuery(), body: object(taskFields) },
  taskList: {
    query: object({
      ...pageFields(),
      status: text({ enum: Task.schema.path('status').enumValues }),
      priority: text({ enum: Task.schema.path('priority').enumValues }),
      assignedTo: objectId(),
      company: objectId(),
      lead: objectId(),
    }),
    ...noBody(),
  },
  taskRead: { params: idParams(), ...noQuery(), ...noBody() },
  taskUpdate: {
    params: idParams(),
    ...noQuery(),
    body: object(taskUpdateFields, { minProperties: 1 }),
  },
  taskDelete: { params: idParams(), ...noQuery(), ...noBody() },

  notificationList: { query: notificationListQuery(), ...noBody() },
  notificationUnreadList: { query: notificationListQuery(false), ...noBody() },
  notificationRead: { params: notificationParams(), ...noQuery(), ...noBody() },
  notificationReadAll: { ...noQuery(), ...noBody() },
  notificationDelete: { params: notificationParams(), ...noQuery(), ...noBody() },

  dashboardSummary: { ...noQuery(), ...noBody() },
  salesRepresentativeAnalytics: {
    query: object({
      representativeId: objectId(),
      startDate: dateString(),
      endDate: dateString(),
    }, { refinements: dateRangeRefinements }),
    ...noBody(),
  },
};
