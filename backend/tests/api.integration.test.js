import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { after, before, describe, it } from 'node:test';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import app from '../src/app.js';
import Campaign from '../src/models/Campaign.js';
import Company from '../src/models/Company.js';
import Notification from '../src/models/Notification.js';
import User from '../src/models/User.js';
import { emitNotificationToRecipient, initializeNotificationSockets } from '../src/services/notificationSocketService.js';
import { calculateIntentScore } from '../src/services/intentScoringService.js';
import { hashPassword } from '../src/utils/password.js';

const jwtSecret = 'marketpulse-api-integration-test-secret';
const testMongoUri = process.env.TEST_MONGO_URI;
process.env.JWT_SECRET = jwtSecret;
process.env.NODE_ENV = 'production';

function isolatedDatabase(testUri) {
  if (!testUri) throw new Error('Set TEST_MONGO_URI to an isolated MongoDB database ending in _test.');

  const uri = new URL(testUri);
  const database = decodeURIComponent(uri.pathname.slice(1).split('/')[0]);
  if (!database.endsWith('_test')) {
    throw new Error('TEST_MONGO_URI database name must end in _test.');
  }

  if (process.env.MONGO_URI) {
    const applicationUri = new URL(process.env.MONGO_URI);
    const applicationDatabase = decodeURIComponent(applicationUri.pathname.slice(1).split('/')[0]);
    if (uri.host === applicationUri.host && database === applicationDatabase) {
      throw new Error('Refusing to run API integration tests against the configured application database.');
    }
  }

  const runDatabase = `${database}_run_${process.pid}_${randomUUID().slice(0, 8)}`;
  uri.pathname = `/${runDatabase}`;
  return { uri: uri.toString(), database: runDatabase };
}

function tokenFor(user, options = {}) {
  const claims = {
    sub: user._id.toString(),
    role: user.role,
    tokenVersion: user.tokenVersion ?? 0,
  };
  return jwt.sign(claims, jwtSecret, options);
}

async function request(baseUrl, path, { method = 'GET', token, body, rawBody } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined || rawBody !== undefined) headers['Content-Type'] = 'application/json';

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    ...(rawBody !== undefined ? { body: rawBody } : {}),
  });
  const text = await response.text();
  let payload = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = text;
    }
  }
  return { response, payload };
}

describe('MarketPulse backend API integration workflows', () => {
  if (!testMongoUri) {
    it('requires an isolated TEST_MONGO_URI for API workflows', { skip: true }, () => {});
    return;
  }

  const isolated = isolatedDatabase(testMongoUri);
  const users = {};
  const tokens = {};
  const records = {};
  const emittedEvents = [];
  const socketRooms = new Map();
  let server;
  let baseUrl;
  let socketMiddleware;
  let socketConnectionHandler;

  before(async () => {
    await mongoose.connect(isolated.uri);
    const passwordHash = await hashPassword('Integration-test-password');
    const userRows = await User.create([
      { name: 'Integration Admin', email: 'admin@example.test', password: passwordHash, role: 'admin' },
      { name: 'Integration Sales Manager', email: 'manager@example.test', password: passwordHash, role: 'sales_manager' },
      { name: 'Integration Representative One', email: 'rep-one@example.test', password: passwordHash, role: 'sales_representative' },
      { name: 'Integration Representative Two', email: 'rep-two@example.test', password: passwordHash, role: 'sales_representative' },
      { name: 'Integration Marketing Manager', email: 'marketing@example.test', password: passwordHash, role: 'marketing_manager' },
    ]);

    for (const user of userRows) {
      users[user.role === 'sales_representative' ? `representative${Object.keys(users).filter(key => key.startsWith('representative')).length + 1}` : user.role] = user;
      if (user.role !== 'sales_representative') users[user.role] = user;
    }
    tokens.admin = tokenFor(users.admin);
    tokens.manager = tokenFor(users.sales_manager);
    tokens.representative = tokenFor(users.representative1);
    tokens.otherRepresentative = tokenFor(users.representative2);
    tokens.marketing = tokenFor(users.marketing_manager);

    const io = {
      use(middleware) { socketMiddleware = middleware; },
      on(event, handler) {
        if (event === 'connection') socketConnectionHandler = handler;
      },
      engine: { on() {} },
      sockets: { adapter: { rooms: socketRooms } },
      to(room) {
        return {
          emit(event, payload) {
            emittedEvents.push({ room, event, payload });
          },
        };
      },
      in(room) {
        return { disconnectSockets() { socketRooms.delete(room); } };
      },
    };
    initializeNotificationSockets(io);

    server = createServer(app);
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    if (server?.listening) await new Promise(resolve => server.close(resolve));
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    }
  });

  it('covers empty analytics, authentication, registration, login and admin-only users', async () => {
    const noToken = await request(baseUrl, '/api/companies');
    assert.equal(noToken.response.status, 401);
    const invalidToken = await request(baseUrl, '/api/companies', { token: 'not-a-jwt' });
    assert.equal(invalidToken.response.status, 401);
    const expiredToken = await request(baseUrl, '/api/companies', {
      token: tokenFor(users.admin, { expiresIn: '-1s' }),
    });
    assert.equal(expiredToken.response.status, 401);

    const companyAnalytics = await request(baseUrl, '/api/companies/analytics', { token: tokens.admin });
    assert.equal(companyAnalytics.response.status, 200);
    assert.equal(companyAnalytics.payload.data.analytics.totalCompanies, 0);
    assert.equal(companyAnalytics.payload.data.analytics.highIntentCompanies, 0);

    const leadAnalytics = await request(baseUrl, '/api/leads/analytics', { token: tokens.admin });
    assert.equal(leadAnalytics.response.status, 200);
    assert.equal(leadAnalytics.payload.data.analytics.totalLeads, 0);
    assert.equal(leadAnalytics.payload.data.analytics.conversionRate, 0);

    const campaignAnalytics = await request(baseUrl, '/api/campaigns/performance', { token: tokens.admin });
    assert.equal(campaignAnalytics.response.status, 200);
    assert.equal(campaignAnalytics.payload.data.analytics.totalCampaigns, 0);

    const salesAnalytics = await request(baseUrl, '/api/sales-representatives/performance', { token: tokens.admin });
    assert.equal(salesAnalytics.response.status, 200);
    assert.equal(salesAnalytics.payload.data.representatives.length, 2);
    assert.ok(salesAnalytics.payload.data.representatives.every(item => item.totalAssignedLeads === 0));

    const dashboard = await request(baseUrl, '/api/dashboard/summary', { token: tokens.admin });
    assert.equal(dashboard.response.status, 200);
    assert.equal(dashboard.payload.data.summary.totalCompanies, 0);

    const registered = await request(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: { name: 'Registered User', email: '  registered@example.test ', password: 'Registration-password' },
    });
    assert.equal(registered.response.status, 201);
    records.registeredUserId = registered.payload.data.user._id;
    assert.equal(registered.payload.data.user.role, 'sales_representative');
    assert.equal(Object.hasOwn(registered.payload.data.user, 'password'), false);

    const duplicate = await request(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: { name: 'Duplicate User', email: 'registered@example.test', password: 'Registration-password' },
    });
    assert.equal(duplicate.response.status, 409);

    const login = await request(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'REGISTERED@example.test', password: 'Registration-password' },
    });
    assert.equal(login.response.status, 200);
    assert.equal(jwt.decode(login.payload.data.token).role, 'sales_representative');
    const failedLogin = await request(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'registered@example.test', password: 'wrong-password' },
    });
    assert.equal(failedLogin.response.status, 401);

    const profile = await request(baseUrl, '/api/users/profile', { token: login.payload.data.token });
    assert.equal(profile.response.status, 200);
    assert.equal(profile.payload.data.user.email, 'registered@example.test');
    const userList = await request(baseUrl, '/api/users', { token: tokens.admin });
    assert.equal(userList.response.status, 200);
    assert.ok(userList.payload.data.users.every(user => !Object.hasOwn(user, 'password')));
    const deniedUserList = await request(baseUrl, '/api/users', { token: tokens.manager });
    assert.equal(deniedUserList.response.status, 403);
    const deleteRegistered = await request(baseUrl, `/api/users/${records.registeredUserId}`, {
      method: 'DELETE', token: tokens.admin,
    });
    assert.equal(deleteRegistered.response.status, 200);
    assert.equal((await request(baseUrl, '/api/users/profile', { token: login.payload.data.token })).response.status, 401);
  });

  it('tests Company, Contact, Campaign, targeting, Lead and Activity workflows across roles', async () => {
    const forbiddenCompany = await request(baseUrl, '/api/companies', {
      method: 'POST',
      token: tokens.representative,
      body: { name: 'Forbidden Company' },
    });
    assert.equal(forbiddenCompany.response.status, 403);

    const companyResponse = await request(baseUrl, '/api/companies', {
      method: 'POST',
      token: tokens.admin,
      body: { name: '  Acme Integration  ', industry: 'Software', companySize: '51-200', intentScore: 0 },
    });
    assert.equal(companyResponse.response.status, 201);
    records.company = companyResponse.payload.data.company;
    assert.equal(records.company.name, 'Acme Integration');
    assert.equal(records.company.owner, users.admin._id.toString());

    const managerCompany = await request(baseUrl, '/api/companies', {
      method: 'POST',
      token: tokens.manager,
      body: { name: 'High Intent Integration', intentScore: 70 },
    });
    assert.equal(managerCompany.response.status, 201);
    records.highIntentCompany = managerCompany.payload.data.company;

    for (const token of Object.values(tokens).slice(0, 5)) {
      assert.equal((await request(baseUrl, '/api/companies', { token })).response.status, 200);
    }
    const companyUpdate = await request(baseUrl, `/api/companies/${records.company._id}`, {
      method: 'PUT',
      token: tokens.admin,
      body: { location: 'Toronto' },
    });
    assert.equal(companyUpdate.response.status, 200);
    assert.equal(companyUpdate.payload.data.company.location, 'Toronto');
    assert.equal((await request(baseUrl, '/api/companies/not-an-id', { token: tokens.admin })).response.status, 400);
    assert.equal((await request(baseUrl, '/api/companies/64b000000000000000000001', { token: tokens.admin })).response.status, 404);
    assert.equal((await request(baseUrl, '/api/companies', {
      method: 'POST', token: tokens.admin, body: { name: 'Bad', owner: users.representative1._id.toString() },
    })).response.status, 400);

    const contactResponse = await request(baseUrl, '/api/contacts', {
      method: 'POST',
      token: tokens.admin,
      body: {
        firstName: 'Taylor',
        lastName: 'Morgan',
        email: 'TAYLOR@EXAMPLE.TEST',
        company: records.company._id,
      },
    });
    assert.equal(contactResponse.response.status, 201);
    records.contact = contactResponse.payload.data.contact;
    assert.equal(records.contact.email, 'taylor@example.test');
    assert.equal(records.contact.company, records.company._id);
    assert.equal((await request(baseUrl, '/api/contacts', {
      method: 'POST', token: tokens.representative, body: { firstName: 'No', lastName: 'Access', email: 'no@example.test', company: records.company._id },
    })).response.status, 403);
    for (const token of Object.values(tokens).slice(0, 5)) {
      assert.equal((await request(baseUrl, '/api/contacts', { token })).response.status, 200);
      assert.equal((await request(baseUrl, `/api/contacts/${records.contact._id}`, { token })).response.status, 200);
    }
    assert.equal((await request(baseUrl, '/api/contacts', {
      method: 'POST', token: tokens.admin, body: { firstName: 'Missing', lastName: 'Company', email: 'missing@example.test', company: '64b000000000000000000001' },
    })).response.status, 404);

    const campaignResponse = await request(baseUrl, '/api/campaigns', {
      method: 'POST',
      token: tokens.admin,
      body: { name: 'Spring Outreach', type: 'email', status: 'active', budget: 250 },
    });
    assert.equal(campaignResponse.response.status, 201);
    records.campaign = campaignResponse.payload.data.campaign;
    assert.equal(records.campaign.owner, users.admin._id.toString());
    for (const token of Object.values(tokens).slice(0, 5)) {
      assert.equal((await request(baseUrl, `/api/campaigns/${records.campaign._id}`, { token })).response.status, 200);
    }
    const campaignUpdate = await request(baseUrl, `/api/campaigns/${records.campaign._id}`, {
      method: 'PUT', token: tokens.marketing, body: { description: 'Updated by marketing' },
    });
    assert.equal(campaignUpdate.response.status, 200);
    for (const token of Object.values(tokens).slice(0, 5)) {
      assert.equal((await request(baseUrl, '/api/campaigns', { token })).response.status, 200);
    }

    const addTarget = await request(baseUrl, `/api/campaigns/${records.campaign._id}/accounts`, {
      method: 'POST', token: tokens.marketing, body: { companyIds: [records.company._id] },
    });
    assert.equal(addTarget.response.status, 200);
    assert.deepEqual(addTarget.payload.data.added, [records.company._id]);
    const duplicateTarget = await request(baseUrl, `/api/campaigns/${records.campaign._id}/accounts`, {
      method: 'POST', token: tokens.marketing, body: { companyIds: [records.company._id] },
    });
    assert.deepEqual(duplicateTarget.payload.data.alreadyExisting, [records.company._id]);
    assert.equal((await request(baseUrl, `/api/campaigns/${records.campaign._id}/accounts`, {
      method: 'POST', token: tokens.representative, body: { companyIds: [records.company._id] },
    })).response.status, 403);
    for (const token of Object.values(tokens).slice(0, 5)) {
      const targets = await request(baseUrl, `/api/campaigns/${records.campaign._id}/accounts`, { token });
      assert.equal(targets.response.status, 200);
      assert.equal(targets.payload.pagination.total, 1);
    }

    const createLead = async ({ email, stage, campaign } = {}) => request(baseUrl, '/api/leads', {
      method: 'POST',
      token: tokens.admin,
      body: {
        firstName: 'Jamie',
        lastName: 'Quinn',
        email,
        company: records.company._id,
        contact: records.contact._id,
        ...(campaign ? { campaign: records.campaign._id } : {}),
        ...(stage ? { stage } : {}),
      },
    });
    const leadOne = await createLead({ email: 'lead-one@example.test', campaign: true });
    const leadTwo = await createLead({ email: 'lead-two@example.test', stage: 'proposal', campaign: true });
    const unattributedLead = await createLead({ email: 'lead-unattributed@example.test', stage: 'converted' });
    assert.equal(leadOne.response.status, 201);
    assert.equal(leadOne.payload.data.lead.owner, users.admin._id.toString());
    records.leadOne = leadOne.payload.data.lead;
    records.leadTwo = leadTwo.payload.data.lead;
    records.unattributedLead = unattributedLead.payload.data.lead;
    assert.equal((await request(baseUrl, '/api/leads', {
      method: 'POST', token: tokens.representative, body: { firstName: 'Denied', lastName: 'Lead', email: 'denied@example.test', company: records.company._id },
    })).response.status, 403);
    assert.equal((await request(baseUrl, '/api/leads', {
      method: 'POST', token: tokens.admin,
      body: { firstName: 'Wrong', lastName: 'Contact', email: 'wrong@example.test', company: records.highIntentCompany._id, contact: records.contact._id },
    })).response.status, 400);
    assert.equal((await request(baseUrl, '/api/leads', {
      method: 'POST', token: tokens.admin,
      body: { firstName: 'Invalid', lastName: 'Stage', email: 'invalid-stage@example.test', company: records.company._id, stage: 'unknown' },
    })).response.status, 400);

    assert.equal((await request(baseUrl, `/api/leads/${records.leadOne._id}/assign`, {
      method: 'PATCH', token: tokens.admin, body: { owner: users.representative1._id.toString() },
    })).response.status, 200);
    assert.equal((await request(baseUrl, `/api/leads/${records.leadTwo._id}/assign`, {
      method: 'PATCH', token: tokens.manager, body: { owner: users.representative2._id.toString() },
    })).response.status, 200);
    assert.equal((await request(baseUrl, `/api/leads/${records.unattributedLead._id}/assign`, {
      method: 'PATCH', token: tokens.admin, body: { owner: users.representative2._id.toString() },
    })).response.status, 200);
    assert.equal((await request(baseUrl, `/api/leads/${records.leadOne._id}/assign`, {
      method: 'PATCH', token: tokens.admin, body: { owner: users.admin._id.toString() },
    })).response.status, 403);
    assert.equal((await request(baseUrl, `/api/leads/${records.leadOne._id}/stage`, {
      method: 'PATCH', token: tokens.representative, body: { stage: 'converted' },
    })).response.status, 200);
    for (const token of Object.values(tokens).slice(0, 5)) {
      assert.equal((await request(baseUrl, `/api/leads/${records.leadOne._id}`, { token })).response.status, 200);
    }

    const activityResponse = await request(baseUrl, '/api/activities', {
      method: 'POST',
      token: tokens.admin,
      body: {
        company: records.company._id,
        campaign: records.campaign._id,
        eventType: 'pricing_page_visit',
        visitedPage: '/pricing',
        sessionId: 'integration-session',
        visitorId: 'integration-visitor',
      },
    });
    assert.equal(activityResponse.response.status, 201);
    records.activity = activityResponse.payload.data.activity;
    assert.equal((await request(baseUrl, '/api/activities', {
      method: 'POST', token: tokens.representative,
      body: { visitorId: 'denied', eventType: 'homepage_visit', visitedPage: '/', sessionId: 'denied' },
    })).response.status, 403);
    for (const token of Object.values(tokens).slice(0, 5)) {
      assert.equal((await request(baseUrl, '/api/activities', { token })).response.status, 200);
      assert.equal((await request(baseUrl, `/api/activities/${records.activity._id}`, { token })).response.status, 200);
    }

    const score = calculateIntentScore([
      { eventType: 'homepage_visit' },
      { eventType: 'pricing_page_visit' },
    ]);
    assert.equal(score.rawTotal, 25);
    assert.equal(score.finalScore, 25);
    const forgedTracking = await request(baseUrl, '/api/tracking', {
      method: 'POST',
      body: {
        visitorId: 'forged-tracking',
        eventType: 'homepage_visit',
        visitedPage: '/',
        sessionId: 'forged-session',
        company: records.company._id,
      },
    });
    assert.equal(forgedTracking.response.status, 400);
    const visitorTracking = await request(baseUrl, '/api/tracking', {
      method: 'POST',
      body: { visitorId: 'public-visitor', eventType: 'homepage_visit', visitedPage: '/', sessionId: 'public-session' },
    });
    assert.equal(visitorTracking.response.status, 201);
    assert.equal(visitorTracking.payload.data.activity.company, null);
    assert.equal((await Company.findById(records.company._id)).intentScore, 0);

    const leadAnalytics = await request(baseUrl, '/api/leads/analytics', { token: tokens.admin });
    assert.equal(leadAnalytics.payload.data.analytics.totalLeads, 3);
    assert.equal(leadAnalytics.payload.data.analytics.totalConvertedLeads, 2);
    assert.equal(leadAnalytics.payload.data.analytics.conversionRate, 66.67);

    const campaignAnalytics = await request(baseUrl, `/api/campaigns/${records.campaign._id}/analytics`, {
      token: tokens.admin,
    });
    assert.equal(campaignAnalytics.response.status, 200);
    assert.equal(campaignAnalytics.payload.data.analytics.totalTargetedCompanies, 1);
    assert.equal(campaignAnalytics.payload.data.analytics.engagedTargetedCompanies, 1);
    assert.equal(campaignAnalytics.payload.data.analytics.totalLeadsGenerated, 2);
    assert.equal(campaignAnalytics.payload.data.analytics.totalConvertedLeads, 1);
    assert.equal(campaignAnalytics.payload.data.analytics.leadConversionRate, 50);

    const campaignPerformance = await request(baseUrl, '/api/campaigns/performance', { token: tokens.admin });
    const performance = campaignPerformance.payload.data.analytics;
    assert.equal(performance.totalCampaigns, 1);
    assert.equal(performance.totalBudget, 250);
    assert.equal(performance.performanceByCampaign[0].targetedCompanies, 1);
    assert.equal(performance.performanceByCampaign[0].engagedTargetCompanies, 1);
    assert.equal(performance.performanceByCampaign[0].attributedLeads, 2);
    assert.equal(performance.performanceByCampaign[0].convertedAttributedLeads, 1);

    const companyAnalytics = await request(baseUrl, '/api/companies/analytics', { token: tokens.admin });
    assert.equal(companyAnalytics.payload.data.analytics.totalCompanies, 2);
    assert.equal(companyAnalytics.payload.data.analytics.highIntentCompanies, 1);
    const highIntent = await request(baseUrl, '/api/companies/high-intent', { token: tokens.admin });
    assert.equal(highIntent.payload.pagination.total, 1);

    const taskOne = await request(baseUrl, '/api/tasks', {
      method: 'POST', token: tokens.admin,
      body: {
        title: 'Follow up with Jamie',
        assignedTo: users.representative1._id.toString(),
        company: records.company._id,
        lead: records.leadOne._id,
      },
    });
    assert.equal(taskOne.response.status, 201);
    records.taskOne = taskOne.payload.data.task;
    const taskTwo = await request(baseUrl, '/api/tasks', {
      method: 'POST', token: tokens.marketing,
      body: { title: 'Prepare campaign report', assignedTo: users.representative2._id.toString() },
    });
    assert.equal(taskTwo.response.status, 201);
    records.taskTwo = taskTwo.payload.data.task;
    assert.equal((await request(baseUrl, '/api/tasks', {
      method: 'POST', token: tokens.representative,
      body: { title: 'Unauthorized task', assignedTo: users.representative1._id.toString() },
    })).response.status, 403);
    const repTaskList = await request(baseUrl, '/api/tasks', { token: tokens.representative });
    assert.equal(repTaskList.response.status, 200);
    assert.deepEqual(repTaskList.payload.data.map(task => task._id), [records.taskOne._id]);
    assert.equal((await request(baseUrl, `/api/tasks/${records.taskTwo._id}`, { token: tokens.representative })).response.status, 404);
    assert.equal((await request(baseUrl, `/api/tasks/${records.taskOne._id}`, {
      method: 'PUT', token: tokens.representative, body: { title: 'Not allowed' },
    })).response.status, 403);
    const taskStatusUpdate = await request(baseUrl, `/api/tasks/${records.taskOne._id}`, {
      method: 'PUT', token: tokens.representative, body: { status: 'completed' },
    });
    assert.equal(taskStatusUpdate.response.status, 200);
    assert.equal(taskStatusUpdate.payload.data.task.status, 'completed');
    assert.equal((await request(baseUrl, `/api/tasks/${records.taskTwo._id}`, {
      method: 'PUT', token: tokens.marketing, body: { description: 'Updated by creator' },
    })).response.status, 200);
    assert.equal((await request(baseUrl, `/api/tasks/${records.taskOne._id}`, { token: tokens.admin })).response.status, 200);

    const salesPerformance = await request(baseUrl, '/api/sales-representatives/performance', { token: tokens.admin });
    const representatives = salesPerformance.payload.data.representatives;
    const repOneMetrics = representatives.find(item => item.representative._id === users.representative1._id.toString());
    const repTwoMetrics = representatives.find(item => item.representative._id === users.representative2._id.toString());
    assert.equal(repOneMetrics.totalAssignedLeads, 1);
    assert.equal(repOneMetrics.convertedLeads, 1);
    assert.equal(repOneMetrics.totalAssignedTasks, 1);
    assert.equal(repOneMetrics.completedTasks, 1);
    assert.equal(repTwoMetrics.totalAssignedLeads, 2);
    assert.equal(repTwoMetrics.totalAssignedTasks, 1);
    const selfPerformance = await request(baseUrl, '/api/sales-representatives/performance', { token: tokens.representative });
    assert.equal(selfPerformance.payload.data.representatives.length, 1);
    assert.equal(selfPerformance.payload.data.representatives[0].representative._id, users.representative1._id.toString());
    assert.equal((await request(baseUrl, '/api/sales-representatives/performance', { token: tokens.marketing })).response.status, 403);

    const dashboardAdmin = await request(baseUrl, '/api/dashboard/summary', { token: tokens.admin });
    assert.equal(dashboardAdmin.payload.data.summary.totalCompanies, 2);
    const dashboardManager = await request(baseUrl, '/api/dashboard/summary', { token: tokens.manager });
    assert.equal(dashboardManager.payload.data.summary.salesPerformance.totalRepresentatives, 2);
    const dashboardRep = await request(baseUrl, '/api/dashboard/summary', { token: tokens.representative });
    assert.equal(dashboardRep.payload.data.summary.salesPerformance.totalRepresentatives, 1);
    assert.equal(Object.hasOwn(dashboardRep.payload.data.summary, 'totalCompanies'), false);
    const dashboardMarketing = await request(baseUrl, '/api/dashboard/summary', { token: tokens.marketing });
    assert.ok(dashboardMarketing.payload.data.summary.campaignPerformance);

    const badJson = await request(baseUrl, '/api/companies', {
      method: 'POST', token: tokens.admin, rawBody: '{"name":',
    });
    assert.equal(badJson.response.status, 400);
    assert.equal(badJson.payload.status, 'error');
    assert.equal(Object.hasOwn(badJson.payload, 'debug'), false);

    const cleanupCompany = await request(baseUrl, '/api/companies', {
      method: 'POST', token: tokens.admin, body: { name: 'Temporary company for delete test' },
    });
    assert.equal(cleanupCompany.response.status, 201);
    const deleteCompany = await request(baseUrl, `/api/companies/${cleanupCompany.payload.data.company._id}`, {
      method: 'DELETE', token: tokens.admin,
    });
    assert.equal(deleteCompany.response.status, 200);
    assert.equal((await request(baseUrl, `/api/companies/${cleanupCompany.payload.data.company._id}`, {
      token: tokens.admin,
    })).response.status, 404);

    for (const task of [records.taskOne, records.taskTwo]) {
      assert.equal((await request(baseUrl, `/api/tasks/${task._id}`, {
        method: 'DELETE', token: tokens.admin,
      })).response.status, 200);
    }
    for (const lead of [records.leadOne, records.leadTwo, records.unattributedLead]) {
      assert.equal((await request(baseUrl, `/api/leads/${lead._id}`, {
        method: 'DELETE', token: tokens.admin,
      })).response.status, 200);
    }
    assert.equal((await request(baseUrl, `/api/leads/${records.leadOne._id}`, { token: tokens.admin })).response.status, 404);
    assert.equal((await request(baseUrl, `/api/contacts/${records.contact._id}`, {
      method: 'DELETE', token: tokens.admin,
    })).response.status, 200);
    assert.equal((await request(baseUrl, `/api/campaigns/${records.campaign._id}/accounts/${records.company._id}`, {
      method: 'DELETE', token: tokens.marketing,
    })).response.status, 200);
    assert.equal((await request(baseUrl, `/api/campaigns/${records.campaign._id}`, {
      method: 'DELETE', token: tokens.admin,
    })).response.status, 200);
    assert.equal((await request(baseUrl, `/api/campaigns/${records.campaign._id}`, {
      token: tokens.admin,
    })).response.status, 404);
    for (const company of [records.company, records.highIntentCompany]) {
      assert.equal((await request(baseUrl, `/api/companies/${company._id}`, {
        method: 'DELETE', token: tokens.admin,
      })).response.status, 200);
    }
  });

  it('enforces notification ownership and recipient-only Socket.IO delivery', async () => {
    const [ownNotification, otherNotification] = await Notification.create([
      {
        recipient: users.representative1._id,
        type: 'task_assigned',
        title: 'Task assigned',
        message: 'A task was assigned to you.',
      },
      {
        recipient: users.representative2._id,
        type: 'lead_assigned',
        title: 'Lead assigned',
        message: 'A lead was assigned to you.',
      },
    ]);

    const ownList = await request(baseUrl, '/api/notifications', { token: tokens.representative });
    assert.equal(ownList.response.status, 200);
    assert.deepEqual(ownList.payload.data.map(item => item._id), [ownNotification._id.toString()]);
    assert.equal((await request(baseUrl, `/api/notifications/${otherNotification._id}/read`, {
      method: 'PATCH', token: tokens.representative,
    })).response.status, 404);
    const markedRead = await request(baseUrl, `/api/notifications/${ownNotification._id}/read`, {
      method: 'PATCH', token: tokens.representative,
    });
    assert.equal(markedRead.response.status, 200);
    assert.equal(markedRead.payload.data.notification.isRead, true);
    assert.equal((await request(baseUrl, '/api/notifications/read-all', {
      method: 'PATCH', token: tokens.representative,
    })).response.status, 200);
    assert.equal((await request(baseUrl, `/api/notifications/${ownNotification._id}`, {
      method: 'DELETE', token: tokens.representative,
    })).response.status, 200);

    const connectSocket = async token => {
      const socket = {
        handshake: { auth: { token } },
        data: {},
        join(room) {
          const roomMembers = socketRooms.get(room) ?? new Set();
          roomMembers.add(this);
          socketRooms.set(room, roomMembers);
        },
        on() {},
      };
      const error = await new Promise(resolve => socketMiddleware(socket, resolve));
      assert.equal(error, undefined);
      socketConnectionHandler(socket);
      return socket;
    };
    await connectSocket(tokens.representative);
    await connectSocket(tokens.otherRepresentative);
    assert.equal(socketRooms.get(`user:${users.representative1._id}`).size, 1);
    assert.equal(socketRooms.get(`user:${users.representative2._id}`).size, 1);

    assert.equal(await emitNotificationToRecipient(otherNotification._id), true);
    assert.deepEqual(emittedEvents.map(event => event.room), [`user:${users.representative2._id}`]);
    assert.equal(emittedEvents[0].event, 'notification:new');
    assert.equal(emittedEvents[0].payload.recipient, users.representative2._id.toString());
    assert.equal(Object.hasOwn(emittedEvents[0].payload, 'password'), false);

    socketRooms.delete(`user:${users.representative1._id}`);
    assert.equal(await emitNotificationToRecipient(ownNotification._id), false);
    assert.equal(emittedEvents.length, 1);
    await assert.rejects(emitNotificationToRecipient('not-an-id'), TypeError);
  });
});
