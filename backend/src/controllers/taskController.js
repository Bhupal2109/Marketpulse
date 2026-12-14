import mongoose from 'mongoose';
import Company from '../models/Company.js';
import Lead from '../models/Lead.js';
import Task from '../models/Task.js';
import User from '../models/User.js';
import { getTaskVisibilityFilter, isPrivilegedTaskRole } from '../utils/taskVisibility.js';
import { normalizeControllerError } from '../utils/applicationError.js';

const TASK_FIELDS = '_id title description assignedTo createdBy dueDate priority status company lead createdAt updatedAt';
const CREATE_FIELDS = new Set(['title', 'description', 'assignedTo', 'dueDate', 'priority', 'status', 'company', 'lead']);
const UPDATE_FIELDS = CREATE_FIELDS;
const LIST_QUERY_FIELDS = new Set(['page', 'limit', 'status', 'priority', 'assignedTo', 'company', 'lead']);
const TASK_CREATOR_ROLE = 'marketing_manager';
const TASK_ASSIGNEE_ROLE = 'sales_representative';
const PRIORITIES = new Set(Task.schema.path('priority').enumValues);
const STATUSES = new Set(Task.schema.path('status').enumValues);

function sendError(response, status, message) {
  return response.status(status).json({ status: 'error', message });
}

function safeTask(task) {
  return {
    _id: task._id,
    title: task.title,
    description: task.description ?? null,
    assignedTo: task.assignedTo,
    createdBy: task.createdBy,
    dueDate: task.dueDate ?? null,
    priority: task.priority,
    status: task.status,
    company: task.company ?? null,
    lead: task.lead ?? null,
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
  };
}

function handleTaskError(error) {
  return normalizeControllerError(error, {
    validationMessage: 'Task data is invalid.',
    unexpectedMessage: 'An unexpected error occurred while managing tasks.',
  });
}

function isValidId(value) {
  return mongoose.isObjectIdOrHexString(value);
}

function parsePositiveInteger(value, defaultValue) {
  if (value === undefined) return defaultValue;
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return null;

  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function validateTaskBody(response, body, allowedFields, { requireCreateFields = false } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    sendError(response, 400, 'A JSON object is required.');
    return false;
  }

  const fields = Object.keys(body);
  if (!fields.length || fields.some(field => !allowedFields.has(field))) {
    sendError(response, 400, 'Task fields are missing or unsupported.');
    return false;
  }

  if (requireCreateFields && (!Object.hasOwn(body, 'title') || !Object.hasOwn(body, 'assignedTo'))) {
    sendError(response, 400, 'Task title and assignedTo are required.');
    return false;
  }

  for (const field of ['title', 'description', 'assignedTo', 'priority', 'status']) {
    if (!Object.hasOwn(body, field)) continue;
    if (field === 'description' && body.description === null) continue;
    if (typeof body[field] !== 'string') {
      sendError(response, 400, 'Task text and enum fields must be strings.');
      return false;
    }
  }

  if (Object.hasOwn(body, 'title') && !body.title.trim()) {
    sendError(response, 400, 'Task title cannot be empty.');
    return false;
  }
  if (Object.hasOwn(body, 'assignedTo') && !body.assignedTo.trim()) {
    sendError(response, 400, 'assignedTo must be a non-empty User ID.');
    return false;
  }
  if (Object.hasOwn(body, 'priority') && !PRIORITIES.has(body.priority)) {
    sendError(response, 400, 'Task priority is invalid.');
    return false;
  }
  if (Object.hasOwn(body, 'status') && !STATUSES.has(body.status)) {
    sendError(response, 400, 'Task status is invalid.');
    return false;
  }

  for (const field of ['assignedTo', 'company', 'lead']) {
    if (!Object.hasOwn(body, field) || body[field] === null) continue;
    if (typeof body[field] !== 'string' || !body[field].trim() || !isValidId(body[field].trim())) {
      sendError(response, 400, `${field} must be a valid ObjectId.`);
      return false;
    }
  }

  if (Object.hasOwn(body, 'dueDate') && body.dueDate !== null
      && (typeof body.dueDate !== 'string' || !body.dueDate.trim() || !Number.isFinite(Date.parse(body.dueDate)))) {
    sendError(response, 400, 'dueDate must be a valid date string.');
    return false;
  }

  return true;
}

async function validateReferences({ assignedTo, company, lead }, response) {
  const [user, companyRecord, leadRecord] = await Promise.all([
    assignedTo ? User.findById(assignedTo).select('_id') : null,
    company ? Company.findById(company).select('_id') : null,
    lead ? Lead.findById(lead).select('_id') : null,
  ]);

  if (assignedTo && !user) {
    sendError(response, 404, 'Assigned User was not found.');
    return false;
  }
  if (company && !companyRecord) {
    sendError(response, 404, 'Company was not found.');
    return false;
  }
  if (lead && !leadRecord) {
    sendError(response, 404, 'Lead was not found.');
    return false;
  }

  return true;
}

function canViewTask(request, task) {
  if (isPrivilegedTaskRole(request.user.role)) return true;
  const userId = String(request.user.sub);
  return String(task.createdBy) === userId || String(task.assignedTo) === userId;
}

function canUpdateDetails(request, task) {
  if (isPrivilegedTaskRole(request.user.role)) return true;
  return request.user.role === TASK_CREATOR_ROLE && String(task.createdBy) === String(request.user.sub);
}

function canUpdateStatus(request, task) {
  if (isPrivilegedTaskRole(request.user.role)) return true;
  const userId = String(request.user.sub);
  if (request.user.role === TASK_CREATOR_ROLE) {
    return String(task.createdBy) === userId || String(task.assignedTo) === userId;
  }
  return request.user.role === TASK_ASSIGNEE_ROLE && String(task.assignedTo) === userId;
}

function validAuthenticatedUser(request) {
  return isValidId(request.user?.sub)
    && User.schema.path('role').enumValues.includes(request.user?.role);
}

export async function createTask(request, response) {
  if (!validAuthenticatedUser(request)) return sendError(response, 401, 'Authenticated user identity is invalid.');
  if (!validateTaskBody(response, request.body, CREATE_FIELDS, { requireCreateFields: true })) return;

  const body = request.body;
  const assignedTo = body.assignedTo.trim();
  const company = body.company === undefined || body.company === null ? undefined : body.company.trim();
  const lead = body.lead === undefined || body.lead === null ? undefined : body.lead.trim();

  try {
    if (!await validateReferences({ assignedTo, company, lead }, response)) return;

    const task = new Task({
      ...body,
      title: body.title.trim(),
      ...(Object.hasOwn(body, 'description') && typeof body.description === 'string'
        ? { description: body.description.trim() }
        : {}),
      assignedTo,
      createdBy: request.user.sub,
      ...(Object.hasOwn(body, 'dueDate') ? { dueDate: body.dueDate === null ? null : new Date(body.dueDate) } : {}),
      ...(Object.hasOwn(body, 'company') ? { company } : {}),
      ...(Object.hasOwn(body, 'lead') ? { lead } : {}),
    });
    await task.save();

    return response.status(201).json({ status: 'success', data: { task: safeTask(task) } });
  } catch (error) {
    throw handleTaskError(error);
  }
}

export async function getTasks(request, response) {
  if (!validAuthenticatedUser(request)) return sendError(response, 401, 'Authenticated user identity is invalid.');

  const query = request.query;
  const keys = Object.keys(query);
  if (keys.some(key => !LIST_QUERY_FIELDS.has(key)) || keys.some(key => typeof query[key] !== 'string')) {
    return sendError(response, 400, 'Task list query parameters are invalid.');
  }

  const page = parsePositiveInteger(query.page, 1);
  const limit = parsePositiveInteger(query.limit, 10);
  if (page === null || limit === null || limit > 100 || !Number.isSafeInteger((page - 1) * limit)) {
    return sendError(response, 400, 'Task list query parameters are invalid.');
  }

  const filters = [];
  const visibility = getTaskVisibilityFilter(request.user);
  if (Object.keys(visibility).length) filters.push(visibility);

  for (const field of ['status', 'priority']) {
    if (!Object.hasOwn(query, field)) continue;
    const allowed = field === 'status' ? STATUSES : PRIORITIES;
    if (!allowed.has(query[field])) return sendError(response, 400, 'Task list query parameters are invalid.');
    filters.push({ [field]: query[field] });
  }

  for (const field of ['assignedTo', 'company', 'lead']) {
    if (!Object.hasOwn(query, field)) continue;
    if (!isValidId(query[field])) return sendError(response, 400, 'Task list query parameters are invalid.');
    filters.push({ [field]: query[field] });
  }

  const filter = filters.length > 1 ? { $and: filters } : filters[0] ?? {};
  const skip = (page - 1) * limit;

  try {
    const [tasks, total] = await Promise.all([
      Task.find(filter).select(TASK_FIELDS).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit),
      Task.countDocuments(filter),
    ]);

    return response.status(200).json({
      data: tasks.map(safeTask),
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) {
    throw handleTaskError(error);
  }
}

export async function getTaskById(request, response) {
  if (!validAuthenticatedUser(request)) return sendError(response, 401, 'Authenticated user identity is invalid.');
  if (!isValidId(request.params.id)) return sendError(response, 400, 'Task ID is invalid.');

  try {
    const task = await Task.findOne({ _id: request.params.id, ...getTaskVisibilityFilter(request.user) }).select(TASK_FIELDS);
    if (!task) return sendError(response, 404, 'Task was not found.');
    return response.status(200).json({ status: 'success', data: { task: safeTask(task) } });
  } catch (error) {
    throw handleTaskError(error);
  }
}

export async function updateTask(request, response) {
  if (!validAuthenticatedUser(request)) return sendError(response, 401, 'Authenticated user identity is invalid.');
  if (!isValidId(request.params.id)) return sendError(response, 400, 'Task ID is invalid.');
  if (!validateTaskBody(response, request.body, UPDATE_FIELDS)) return;

  const fields = Object.keys(request.body);
  const statusOnly = fields.length === 1 && fields[0] === 'status';

  try {
    const task = await Task.findById(request.params.id);
    if (!task) return sendError(response, 404, 'Task was not found.');

    if (!canViewTask(request, task)) {
      return sendError(response, 404, 'Task was not found.');
    }
    if (statusOnly ? !canUpdateStatus(request, task) : !canUpdateDetails(request, task)) {
      return sendError(response, 403, statusOnly
        ? 'You do not have permission to update this task status.'
        : 'You do not have permission to update task details.');
    }

    const assignedTo = Object.hasOwn(request.body, 'assignedTo') ? request.body.assignedTo.trim() : undefined;
    const company = Object.hasOwn(request.body, 'company')
      ? (request.body.company === null ? undefined : request.body.company.trim())
      : undefined;
    const lead = Object.hasOwn(request.body, 'lead')
      ? (request.body.lead === null ? undefined : request.body.lead.trim())
      : undefined;
    if (!await validateReferences({ assignedTo, company, lead }, response)) return;

    for (const field of fields) {
      if (field === 'assignedTo') task.assignedTo = assignedTo;
      else if (field === 'company') task.company = company;
      else if (field === 'lead') task.lead = lead;
      else if (field === 'dueDate') task.dueDate = request.body.dueDate === null ? null : new Date(request.body.dueDate);
      else if (field === 'title') task.title = request.body.title.trim();
      else if (field === 'description') task.description = request.body.description === null ? undefined : request.body.description.trim();
      else task[field] = request.body[field];
    }

    await task.save();
    return response.status(200).json({ status: 'success', data: { task: safeTask(task) } });
  } catch (error) {
    throw handleTaskError(error);
  }
}

export async function deleteTask(request, response) {
  if (!validAuthenticatedUser(request)) return sendError(response, 401, 'Authenticated user identity is invalid.');
  if (!isValidId(request.params.id)) return sendError(response, 400, 'Task ID is invalid.');

  try {
    const task = await Task.findById(request.params.id);
    if (!task) return sendError(response, 404, 'Task was not found.');
    if (!canViewTask(request, task)) return sendError(response, 404, 'Task was not found.');

    const mayDelete = isPrivilegedTaskRole(request.user.role)
      || (request.user.role === TASK_CREATOR_ROLE && String(task.createdBy) === String(request.user.sub));
    if (!mayDelete) return sendError(response, 403, 'You do not have permission to delete this task.');

    await task.deleteOne();
    return response.status(200).json({ status: 'success', message: 'Task deleted successfully.' });
  } catch (error) {
    throw handleTaskError(error);
  }
}
