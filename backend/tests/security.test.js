import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { after, before, describe, it } from 'node:test';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import app from '../src/app.js';
import Campaign from '../src/models/Campaign.js';
import Company from '../src/models/Company.js';
import User from '../src/models/User.js';
import socketAuthMiddleware from '../src/middleware/socketAuthMiddleware.js';
import { createRateLimiter } from '../src/middleware/rateLimit.js';
import { initializeNotificationSockets } from '../src/services/notificationSocketService.js';
import { hashPassword } from '../src/utils/password.js';

const jwtSecret = 'marketpulse-task45-test-secret';
process.env.JWT_SECRET = jwtSecret;
process.env.NODE_ENV = 'production';

function getIsolatedMongoUri(testMongoUri) {
  if (!testMongoUri || testMongoUri === process.env.MONGO_URI) {
    throw new Error('Set TEST_MONGO_URI to a separate MongoDB database whose name ends in _test.');
  }

  const parsedUri = new URL(testMongoUri);
  const configuredDatabase = decodeURIComponent(parsedUri.pathname.slice(1).split('/')[0]);
  if (!configuredDatabase.endsWith('_test')) {
    throw new Error('TEST_MONGO_URI database name must end in _test.');
  }

  const database = `${configuredDatabase}_run_${process.pid}_${randomUUID().slice(0, 8)}`;
  parsedUri.pathname = `/${database}`;
  return { uri: parsedUri.toString(), database };
}

function tokenFor(user, tokenVersion = 0) {
  return jwt.sign({
    sub: user._id.toString(),
    role: user.role,
    tokenVersion,
  }, jwtSecret, { expiresIn: '1h' });
}

function socketAuthentication(token) {
  const socket = { handshake: { auth: { token } }, data: {} };
  return new Promise((resolve) => {
    socketAuthMiddleware(socket, error => resolve({ error, socket }));
  });
}

async function request(baseUrl, path, { method = 'GET', token, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  return { response, payload: text ? JSON.parse(text) : null };
}

describe('Task 45 backend security', () => {
  it('enforces the rate limiter window and request limit', async () => {
    const limiter = createRateLimiter({ limit: 2, windowMs: 60_000 });
    const createResponse = () => ({
      headers: {},
      statusCode: 0,
      body: undefined,
      set(name, value) { this.headers[name] = value; return this; },
      status(code) { this.statusCode = code; return this; },
      json(body) { this.body = body; return this; },
    });

    for (let count = 0; count < 2; count += 1) {
      const response = createResponse();
      let proceeded = false;
      limiter({ ip: 'rate-limit-unit-test' }, response, () => { proceeded = true; });
      assert.equal(proceeded, true);
    }

    const limitedResponse = createResponse();
    let proceeded = false;
    limiter({ ip: 'rate-limit-unit-test' }, limitedResponse, () => { proceeded = true; });
    assert.equal(proceeded, false);
    assert.equal(limitedResponse.statusCode, 429);
    assert.ok(Number(limitedResponse.headers['Retry-After']) >= 1);
    assert.equal(limitedResponse.body.status, 'error');
  });

  const testMongoUri = process.env.TEST_MONGO_URI;
  if (!testMongoUri) {
    it('runs isolated MongoDB security integration checks when TEST_MONGO_URI is set', { skip: true }, () => {});
    return;
  }

  const isolatedDatabase = getIsolatedMongoUri(testMongoUri);
  let server;
  let baseUrl;
  let admin;
  let representative;
  let adminToken;
  const disconnectedRooms = [];

  before(async () => {
    await mongoose.connect(isolatedDatabase.uri);
    const passwordHash = await hashPassword('Task45-test-password');
    [admin, representative] = await User.create([
      { name: 'Test Admin', email: 'admin.task45@example.test', password: passwordHash, role: 'admin' },
      {
        name: 'Test Representative',
        email: 'rep.task45@example.test',
        password: passwordHash,
        role: 'sales_representative',
      },
    ]);
    adminToken = tokenFor(admin);

    initializeNotificationSockets({
      use() {},
      on() {},
      engine: { on() {} },
      in(room) {
        return {
          disconnectSockets(close) {
            disconnectedRooms.push({ room, close });
          },
        };
      },
    });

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

  it('invalidates HTTP and Socket.IO credentials after role, password, and account changes', async () => {
    const login = await request(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: representative.email, password: 'Task45-test-password' },
    });
    assert.equal(login.response.status, 200);
    const representativeToken = login.payload.data.token;
    assert.equal(jwt.decode(representativeToken).tokenVersion, 0);

    const validSocket = await socketAuthentication(representativeToken);
    assert.equal(validSocket.error, undefined);
    assert.equal(validSocket.socket.data.user.sub, representative._id.toString());

    const roleUpdate = await request(baseUrl, `/api/users/${representative._id}`, {
      method: 'PUT',
      token: adminToken,
      body: { role: 'sales_manager' },
    });
    assert.equal(roleUpdate.response.status, 200);
    assert.equal(disconnectedRooms.at(-1).room, `user:${representative._id}`);
    assert.equal(disconnectedRooms.at(-1).close, true);

    const staleRoleRequest = await request(baseUrl, '/api/users/profile', { token: representativeToken });
    assert.equal(staleRoleRequest.response.status, 401);
    const staleRoleSocket = await socketAuthentication(representativeToken);
    assert.ok(staleRoleSocket.error);

    const managerLogin = await request(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: representative.email, password: 'Task45-test-password' },
    });
    assert.equal(managerLogin.response.status, 200);
    const managerToken = managerLogin.payload.data.token;
    assert.equal(jwt.decode(managerToken).tokenVersion, 1);
    const managerSocket = await socketAuthentication(managerToken);
    assert.equal(managerSocket.error, undefined);

    const passwordChange = await request(baseUrl, '/api/users/change-password', {
      method: 'PUT',
      token: managerToken,
      body: {
        currentPassword: 'Task45-test-password',
        newPassword: 'Task45-new-password',
        confirmPassword: 'Task45-new-password',
      },
    });
    assert.equal(passwordChange.response.status, 200);
    assert.equal(disconnectedRooms.at(-1).room, `user:${representative._id}`);

    const stalePasswordRequest = await request(baseUrl, '/api/users/profile', { token: managerToken });
    assert.equal(stalePasswordRequest.response.status, 401);
    const stalePasswordSocket = await socketAuthentication(managerToken);
    assert.ok(stalePasswordSocket.error);

    const newPasswordLogin = await request(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: representative.email, password: 'Task45-new-password' },
    });
    assert.equal(newPasswordLogin.response.status, 200);
    const currentToken = newPasswordLogin.payload.data.token;
    assert.equal(jwt.decode(currentToken).tokenVersion, 2);

    const oldPasswordLogin = await request(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: representative.email, password: 'Task45-test-password' },
    });
    assert.equal(oldPasswordLogin.response.status, 401);

    const deletion = await request(baseUrl, `/api/users/${representative._id}`, {
      method: 'DELETE',
      token: adminToken,
    });
    assert.equal(deletion.response.status, 200);
    assert.equal(disconnectedRooms.at(-1).room, `user:${representative._id}`);
    const deletedAccountRequest = await request(baseUrl, '/api/users/profile', { token: currentToken });
    assert.equal(deletedAccountRequest.response.status, 401);
    const deletedAccountSocket = await socketAuthentication(currentToken);
    assert.ok(deletedAccountSocket.error);

    for (let attempt = 0; attempt < 6; attempt += 1) {
      const failedLogin = await request(baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { email: 'unknown.task45@example.test', password: 'Task45-test-password' },
      });
      assert.equal(failedLogin.response.status, 401);
    }
    const throttledLogin = await request(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'unknown.task45@example.test', password: 'Task45-test-password' },
    });
    assert.equal(throttledLogin.response.status, 429);
    assert.ok(Number(throttledLogin.response.headers.get('retry-after')) >= 1);
  });

  it('sets baseline HTTP security headers and limits public tracking to anonymous visitor events', async () => {
    const health = await request(baseUrl, '/api/health');
    assert.equal(health.response.status, 200);
    assert.equal(health.response.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(health.response.headers.get('x-frame-options'), 'DENY');
    assert.equal(health.response.headers.get('referrer-policy'), 'no-referrer');
    assert.equal(health.response.headers.get('content-security-policy'), "default-src 'none'; base-uri 'none'; frame-ancestors 'none'");
    assert.equal(health.response.headers.get('strict-transport-security'), null);

    const company = await Company.create({ name: 'Tracking Security Test', intentScore: 40 });
    const campaign = await Campaign.create({
      name: 'Tracking Security Campaign',
      type: 'email',
      owner: admin._id,
    });
    const trackingBody = {
      visitorId: 'task45-anonymous-visitor',
      eventType: 'homepage_visit',
      visitedPage: '/',
      sessionId: 'task45-session',
    };

    const attributedCompanyEvent = await request(baseUrl, '/api/tracking', {
      method: 'POST',
      body: { ...trackingBody, company: company._id.toString() },
    });
    assert.equal(attributedCompanyEvent.response.status, 400);
    assert.ok(Array.isArray(attributedCompanyEvent.payload.errors));

    const attributedCampaignEvent = await request(baseUrl, '/api/tracking', {
      method: 'POST',
      body: { ...trackingBody, campaign: campaign._id.toString() },
    });
    assert.equal(attributedCampaignEvent.response.status, 400);

    const visitorEvent = await request(baseUrl, '/api/tracking', {
      method: 'POST',
      body: trackingBody,
    });
    assert.equal(visitorEvent.response.status, 201);
    assert.equal(visitorEvent.payload.data.activity.company, null);
    assert.equal(visitorEvent.payload.data.activity.campaign, null);
    assert.equal((await Company.findById(company._id)).intentScore, 40);

    for (let attempt = 0; attempt < 57; attempt += 1) {
      const invalidEvent = await request(baseUrl, '/api/tracking', {
        method: 'POST',
        body: {},
      });
      assert.equal(invalidEvent.response.status, 400);
    }
    const throttledTracking = await request(baseUrl, '/api/tracking', {
      method: 'POST',
      body: {},
    });
    assert.equal(throttledTracking.response.status, 429);
    assert.ok(Number(throttledTracking.response.headers.get('retry-after')) >= 1);
  });
});
