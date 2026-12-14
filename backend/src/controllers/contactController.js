import mongoose from 'mongoose';
import Company from '../models/Company.js';
import Contact from '../models/Contact.js';
import { normalizeControllerError } from '../utils/applicationError.js';

const CONTACT_FIELDS = '_id firstName lastName email phone jobTitle company owner createdAt updatedAt';
const CREATE_FIELDS = new Set(['firstName', 'lastName', 'email', 'phone', 'jobTitle', 'company']);
const UPDATE_FIELDS = new Set(['firstName', 'lastName', 'email', 'phone', 'jobTitle', 'company']);

function sendError(response, status, message) {
  return response.status(status).json({ status: 'error', message });
}

function safeContact(contact) {
  return {
    _id: contact._id,
    firstName: contact.firstName,
    lastName: contact.lastName,
    email: contact.email,
    phone: contact.phone ?? null,
    jobTitle: contact.jobTitle ?? null,
    company: contact.company,
    owner: contact.owner ?? null,
    createdAt: contact.createdAt,
    updatedAt: contact.updatedAt,
  };
}

function handleContactError(error) {
  return normalizeControllerError(error, {
    duplicateMessage: 'Contact conflicts with existing data.',
    validationMessage: 'Contact data is invalid.',
    unexpectedMessage: 'An unexpected error occurred while managing contacts.',
  });
}

function hasOnlyFields(body, allowedFields) {
  return Object.keys(body).every(field => allowedFields.has(field));
}

function isValidObjectId(value) {
  return mongoose.isObjectIdOrHexString(value);
}

function validateContactBody(response, body, allowedFields, requireAllFields = false) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    sendError(response, 400, 'A JSON object is required.');
    return false;
  }

  const fields = Object.keys(body);
  if (!fields.length || !hasOnlyFields(body, allowedFields)) {
    sendError(response, 400, 'Contact fields are missing or unsupported.');
    return false;
  }

  if (requireAllFields) {
    for (const field of ['firstName', 'lastName', 'email', 'company']) {
      if (!Object.hasOwn(body, field)) {
        sendError(response, 400, 'First name, last name, email, and company are required.');
        return false;
      }
    }
  }

  for (const field of fields) {
    if (typeof body[field] !== 'string') {
      sendError(response, 400, 'Contact fields must be strings.');
      return false;
    }
    if (['firstName', 'lastName', 'email', 'company'].includes(field) && !body[field].trim()) {
      sendError(response, 400, 'Required contact fields cannot be empty.');
      return false;
    }
  }

  return true;
}

function isValidContactId(id) {
  return isValidObjectId(id);
}

export async function createContact(request, response) {
  const body = request.body;
  if (!validateContactBody(response, body, CREATE_FIELDS, true)) return;

  const companyId = body.company.trim();
  if (!isValidObjectId(companyId)) {
    return sendError(response, 400, 'Company ID is invalid.');
  }

  try {
    const companyExists = await Company.exists({ _id: companyId });
    if (!companyExists) {
      return sendError(response, 404, 'Company was not found.');
    }

    const contact = new Contact({
      ...body,
      firstName: body.firstName.trim(),
      lastName: body.lastName.trim(),
      email: body.email.trim().toLowerCase(),
      company: companyId,
      owner: request.user.sub,
    });
    await contact.save();

    return response.status(201).json({
      status: 'success',
      data: { contact: safeContact(contact) },
    });
  } catch (error) {
    throw handleContactError(error);
  }
}

export async function getContacts(_request, response) {
  try {
    const contacts = await Contact.find().select(CONTACT_FIELDS);
    return response.status(200).json({
      status: 'success',
      data: contacts.map(safeContact),
    });
  } catch (error) {
    throw handleContactError(error);
  }
}

export async function getContactById(request, response) {
  if (!isValidContactId(request.params.id)) {
    return sendError(response, 400, 'Contact ID is invalid.');
  }

  try {
    const contact = await Contact.findById(request.params.id).select(CONTACT_FIELDS);
    if (!contact) {
      return sendError(response, 404, 'Contact was not found.');
    }

    return response.status(200).json({
      status: 'success',
      data: { contact: safeContact(contact) },
    });
  } catch (error) {
    throw handleContactError(error);
  }
}

export async function updateContact(request, response) {
  if (!isValidContactId(request.params.id)) {
    return sendError(response, 400, 'Contact ID is invalid.');
  }

  const body = request.body;
  if (!validateContactBody(response, body, UPDATE_FIELDS)) return;

  const companyId = Object.hasOwn(body, 'company') ? body.company.trim() : undefined;
  if (companyId !== undefined && !isValidObjectId(companyId)) {
    return sendError(response, 400, 'Company ID is invalid.');
  }

  try {
    const contact = await Contact.findById(request.params.id);
    if (!contact) {
      return sendError(response, 404, 'Contact was not found.');
    }

    if (companyId !== undefined) {
      const companyExists = await Company.exists({ _id: companyId });
      if (!companyExists) {
        return sendError(response, 404, 'Company was not found.');
      }
    }

    for (const field of Object.keys(body)) {
      contact[field] = field === 'company' ? companyId : body[field];
    }
    await contact.save();

    return response.status(200).json({
      status: 'success',
      data: { contact: safeContact(contact) },
    });
  } catch (error) {
    throw handleContactError(error);
  }
}

export async function deleteContact(request, response) {
  if (!isValidContactId(request.params.id)) {
    return sendError(response, 400, 'Contact ID is invalid.');
  }

  try {
    const contact = await Contact.findById(request.params.id);
    if (!contact) {
      return sendError(response, 404, 'Contact was not found.');
    }

    await contact.deleteOne();
    return response.status(200).json({
      status: 'success',
      message: 'Contact deleted successfully.',
    });
  } catch (error) {
    throw handleContactError(error);
  }
}
