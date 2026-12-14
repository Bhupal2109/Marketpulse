import mongoose from 'mongoose';
import Company from '../models/Company.js';
import Contact from '../models/Contact.js';
import Campaign from '../models/Campaign.js';
import Lead from '../models/Lead.js';
import User from '../models/User.js';
import { normalizeControllerError } from '../utils/applicationError.js';

const LEAD_FIELDS = '_id firstName lastName email phone company campaign contact owner source stage notes createdAt updatedAt';
const CREATE_FIELDS = new Set(['firstName', 'lastName', 'email', 'phone', 'company', 'campaign', 'contact', 'source', 'stage', 'notes']);
const UPDATE_FIELDS = new Set(['firstName', 'lastName', 'email', 'phone', 'company', 'campaign', 'contact', 'source', 'stage', 'notes']);
const REQUIRED_FIELDS = ['firstName', 'lastName', 'email', 'company'];
const REQUIRED_TEXT_FIELDS = new Set(['firstName', 'lastName', 'email', 'company']);
const LEAD_STAGES = new Set(Lead.schema.path('stage').enumValues);

function sendError(response, status, message) {
  return response.status(status).json({ status: 'error', message });
}

function safeLead(lead) {
  return {
    _id: lead._id,
    firstName: lead.firstName,
    lastName: lead.lastName,
    email: lead.email,
    phone: lead.phone ?? null,
    company: lead.company,
    campaign: lead.campaign ?? null,
    contact: lead.contact ?? null,
    owner: lead.owner ?? null,
    source: lead.source,
    stage: lead.stage,
    notes: lead.notes ?? null,
    createdAt: lead.createdAt,
    updatedAt: lead.updatedAt,
  };
}

function handleLeadError(error) {
  return normalizeControllerError(error, {
    duplicateMessage: 'Lead conflicts with existing data.',
    validationMessage: 'Lead data is invalid.',
    unexpectedMessage: 'An unexpected error occurred while managing leads.',
  });
}

function hasOnlyFields(body, allowedFields) {
  return Object.keys(body).every(field => allowedFields.has(field));
}

function isValidObjectId(value) {
  return mongoose.isObjectIdOrHexString(value);
}

function validateLeadBody(response, body, allowedFields, {
  requireAllFields = false,
  allowUnsetContact = false,
  allowUnsetCampaign = false,
} = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    sendError(response, 400, 'A JSON object is required.');
    return false;
  }

  const fields = Object.keys(body);
  if (!fields.length || !hasOnlyFields(body, allowedFields)) {
    sendError(response, 400, 'Lead fields are missing or unsupported.');
    return false;
  }

  if (requireAllFields && REQUIRED_FIELDS.some(field => !Object.hasOwn(body, field))) {
    sendError(response, 400, 'First name, last name, email, and company are required.');
    return false;
  }

  for (const field of fields) {
    if (field === 'contact' && allowUnsetContact && body.contact === null) continue;
    if (field === 'campaign' && allowUnsetCampaign && body.campaign === null) continue;
    if (typeof body[field] !== 'string') {
      sendError(response, 400, 'Lead fields must be strings, except optional references may be null when cleared.');
      return false;
    }
    if (REQUIRED_TEXT_FIELDS.has(field) && !body[field].trim()) {
      sendError(response, 400, 'Required Lead fields cannot be empty.');
      return false;
    }
  }

  return true;
}

function validLeadId(id) {
  return isValidObjectId(id);
}

async function getContactForCompany(contactId, companyId, response) {
  if (!isValidObjectId(contactId)) {
    sendError(response, 400, 'Contact ID is invalid.');
    return null;
  }

  const contact = await Contact.findById(contactId).select('_id company');
  if (!contact) {
    sendError(response, 404, 'Contact was not found.');
    return null;
  }

  if (contact.company.toString() !== companyId.toString()) {
    sendError(response, 400, 'Contact does not belong to the selected company.');
    return null;
  }

  return contact;
}

export async function createLead(request, response) {
  const body = request.body;
  if (!validateLeadBody(response, body, CREATE_FIELDS, { requireAllFields: true })) return;

  const companyId = body.company.trim();
  if (!isValidObjectId(companyId)) {
    return sendError(response, 400, 'Company ID is invalid.');
  }

  const contactId = body.contact === undefined ? undefined : body.contact.trim();
  if (contactId !== undefined && !isValidObjectId(contactId)) {
    return sendError(response, 400, 'Contact ID is invalid.');
  }

  const campaignId = body.campaign === undefined ? undefined : body.campaign.trim();
  if (campaignId !== undefined && !isValidObjectId(campaignId)) {
    return sendError(response, 400, 'Campaign ID is invalid.');
  }

  try {
    const company = await Company.findById(companyId).select('_id');
    if (!company) {
      return sendError(response, 404, 'Company was not found.');
    }

    if (contactId !== undefined) {
      const contact = await getContactForCompany(contactId, companyId, response);
      if (!contact) return;
    }

    if (campaignId !== undefined) {
      const campaign = await Campaign.findById(campaignId).select('_id');
      if (!campaign) return sendError(response, 404, 'Campaign was not found.');
    }

    const lead = new Lead({
      ...body,
      firstName: body.firstName.trim(),
      lastName: body.lastName.trim(),
      email: body.email.trim().toLowerCase(),
      company: companyId,
      ...(campaignId === undefined ? {} : { campaign: campaignId }),
      ...(contactId === undefined ? {} : { contact: contactId }),
      owner: request.user.sub,
    });
    await lead.save();

    return response.status(201).json({
      status: 'success',
      data: { lead: safeLead(lead) },
    });
  } catch (error) {
    throw handleLeadError(error);
  }
}

export async function getLeads(_request, response) {
  try {
    const leads = await Lead.find().select(LEAD_FIELDS);
    return response.status(200).json({
      status: 'success',
      data: leads.map(safeLead),
    });
  } catch (error) {
    throw handleLeadError(error);
  }
}

export async function getLeadById(request, response) {
  if (!validLeadId(request.params.id)) {
    return sendError(response, 400, 'Lead ID is invalid.');
  }

  try {
    const lead = await Lead.findById(request.params.id).select(LEAD_FIELDS);
    if (!lead) {
      return sendError(response, 404, 'Lead was not found.');
    }

    return response.status(200).json({
      status: 'success',
      data: { lead: safeLead(lead) },
    });
  } catch (error) {
    throw handleLeadError(error);
  }
}

export async function updateLead(request, response) {
  if (!validLeadId(request.params.id)) {
    return sendError(response, 400, 'Lead ID is invalid.');
  }

  const body = request.body;
  if (!validateLeadBody(response, body, UPDATE_FIELDS, { allowUnsetContact: true, allowUnsetCampaign: true })) return;

  const submittedCompanyId = Object.hasOwn(body, 'company') ? body.company.trim() : undefined;
  if (submittedCompanyId !== undefined && !isValidObjectId(submittedCompanyId)) {
    return sendError(response, 400, 'Company ID is invalid.');
  }

  const submittedContactId = Object.hasOwn(body, 'contact') && body.contact !== null
    ? body.contact.trim()
    : undefined;
  const submittedCampaignId = Object.hasOwn(body, 'campaign') && body.campaign !== null
    ? body.campaign.trim()
    : undefined;
  if (submittedContactId !== undefined && !isValidObjectId(submittedContactId)) {
    return sendError(response, 400, 'Contact ID is invalid.');
  }
  if (submittedCampaignId !== undefined && !isValidObjectId(submittedCampaignId)) {
    return sendError(response, 400, 'Campaign ID is invalid.');
  }

  try {
    const lead = await Lead.findById(request.params.id);
    if (!lead) {
      return sendError(response, 404, 'Lead was not found.');
    }

    const nextCompanyId = submittedCompanyId ?? lead.company.toString();
    const nextContactId = Object.hasOwn(body, 'contact')
      ? submittedContactId ?? null
      : lead.contact?.toString() ?? null;

    if (submittedCompanyId !== undefined) {
      const company = await Company.findById(nextCompanyId).select('_id');
      if (!company) {
        return sendError(response, 404, 'Company was not found.');
      }
    }

    if (submittedCampaignId !== undefined) {
      const campaign = await Campaign.findById(submittedCampaignId).select('_id');
      if (!campaign) return sendError(response, 404, 'Campaign was not found.');
    }

    if (nextContactId) {
      const contact = await getContactForCompany(nextContactId, nextCompanyId, response);
      if (!contact) return;
    }

    for (const field of Object.keys(body)) {
      if (field === 'company') lead.company = nextCompanyId;
      else if (field === 'campaign') lead.campaign = body.campaign === null ? null : submittedCampaignId;
      else if (field === 'contact') lead.contact = nextContactId;
      else lead[field] = body[field];
    }
    await lead.save();

    return response.status(200).json({
      status: 'success',
      data: { lead: safeLead(lead) },
    });
  } catch (error) {
    throw handleLeadError(error);
  }
}

export async function deleteLead(request, response) {
  if (!validLeadId(request.params.id)) {
    return sendError(response, 400, 'Lead ID is invalid.');
  }

  try {
    const lead = await Lead.findById(request.params.id);
    if (!lead) {
      return sendError(response, 404, 'Lead was not found.');
    }

    await lead.deleteOne();
    return response.status(200).json({
      status: 'success',
      message: 'Lead deleted successfully.',
    });
  } catch (error) {
    throw handleLeadError(error);
  }
}

export async function assignLead(request, response) {
  if (!validLeadId(request.params.id)) {
    return sendError(response, 400, 'Lead ID is invalid.');
  }

  const body = request.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)
      || Object.keys(body).length !== 1 || !Object.hasOwn(body, 'owner')
      || typeof body.owner !== 'string' || !body.owner.trim()) {
    return sendError(response, 400, 'A valid owner field is required.');
  }

  const ownerId = body.owner.trim();
  if (!isValidObjectId(ownerId)) {
    return sendError(response, 400, 'User ID is invalid.');
  }

  try {
    const lead = await Lead.findById(request.params.id);
    if (!lead) {
      return sendError(response, 404, 'Lead was not found.');
    }

    const owner = await User.findById(ownerId).select('_id role');
    if (!owner) {
      return sendError(response, 404, 'User was not found.');
    }
    if (owner.role !== 'sales_representative') {
      return sendError(response, 403, 'Only sales representatives can be assigned leads.');
    }

    lead.owner = owner._id;
    await lead.save();

    return response.status(200).json({
      status: 'success',
      data: { lead: safeLead(lead) },
    });
  } catch (error) {
    throw handleLeadError(error);
  }
}

export async function updateLeadStage(request, response) {
  if (!validLeadId(request.params.id)) {
    return sendError(response, 400, 'Lead ID is invalid.');
  }

  const body = request.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)
      || Object.keys(body).length !== 1 || !Object.hasOwn(body, 'stage')
      || typeof body.stage !== 'string' || !LEAD_STAGES.has(body.stage)) {
    return sendError(response, 400, 'A valid stage field is required.');
  }

  try {
    const lead = await Lead.findById(request.params.id);
    if (!lead) {
      return sendError(response, 404, 'Lead was not found.');
    }

    lead.stage = body.stage;
    await lead.save();

    return response.status(200).json({
      status: 'success',
      data: { lead: safeLead(lead) },
    });
  } catch (error) {
    throw handleLeadError(error);
  }
}
