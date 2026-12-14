import mongoose from 'mongoose';
import { ApplicationError } from '../utils/applicationError.js';

function addError(errors, path, message) {
  errors.push({ path, message });
}

function validateValue(value, schema, path, errors, request, present = true) {
  if ((!present || value === undefined) && !schema.required) return;
  if (!present || value === undefined) {
    addError(errors, path, 'is required.');
    return;
  }
  if (value === null) {
    if (schema.nullable) return;
    addError(errors, path, 'cannot be null.');
    return;
  }

  if (schema.type === 'string') {
    if (typeof value !== 'string') {
      addError(errors, path, 'must be a string.');
      return;
    }

    const checkedValue = schema.trim ? value.trim() : value;
    if (schema.minLength !== undefined && checkedValue.length < schema.minLength) {
      addError(errors, path, `must contain at least ${schema.minLength} characters.`);
    }
    if (schema.maxLength !== undefined && checkedValue.length > schema.maxLength) {
      addError(errors, path, `must contain no more than ${schema.maxLength} characters.`);
    }
    if (schema.maxBytes !== undefined && Buffer.byteLength(value, 'utf8') > schema.maxBytes) {
      addError(errors, path, `must not exceed ${schema.maxBytes} UTF-8 bytes.`);
    }
    if (schema.pattern && !schema.pattern.test(checkedValue)) {
      addError(errors, path, schema.patternMessage ?? 'has an invalid format.');
    }
    if (schema.enum && !schema.enum.includes(checkedValue)) {
      addError(errors, path, 'must be one of the supported values.');
    }
    if (schema.format === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(checkedValue)) {
      addError(errors, path, 'must be a valid email address.');
    }
    if (schema.format === 'date' && !Number.isFinite(Date.parse(checkedValue))) {
      addError(errors, path, 'must be a valid date string.');
    }
    if (schema.format === 'objectId' && !mongoose.isObjectIdOrHexString(checkedValue)) {
      addError(errors, path, 'must be a valid ObjectId.');
    }
    return;
  }

  if (schema.type === 'queryInteger') {
    if (typeof value !== 'string' || !/^\d+$/.test(value)) {
      addError(errors, path, 'must be a positive integer.');
      return;
    }
    const parsedValue = Number(value);
    if (!Number.isSafeInteger(parsedValue)
        || (schema.min !== undefined && parsedValue < schema.min)
        || (schema.max !== undefined && parsedValue > schema.max)) {
      addError(errors, path, 'is outside the allowed integer range.');
    }
    return;
  }

  if (schema.type === 'number') {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      addError(errors, path, 'must be a finite number.');
      return;
    }
    if ((schema.min !== undefined && value < schema.min)
        || (schema.max !== undefined && value > schema.max)) {
      addError(errors, path, 'is outside the allowed numeric range.');
    }
    return;
  }

  if (schema.type === 'object') {
    if (typeof value !== 'object' || Array.isArray(value)) {
      addError(errors, path, 'must be an object.');
      return;
    }

    const keys = Object.keys(value);
    if (schema.minProperties !== undefined && keys.length < schema.minProperties) {
      addError(errors, path, 'must contain at least one supported field.');
    }
    if (schema.maxProperties !== undefined && keys.length > schema.maxProperties) {
      addError(errors, path, 'contains too many fields.');
    }
    if (schema.allowUnknown !== true) {
      for (const key of keys) {
        if (!Object.hasOwn(schema.fields, key)) addError(errors, `${path}.${key}`, 'is not allowed.');
      }
    }
    for (const [key, fieldSchema] of Object.entries(schema.fields)) {
      validateValue(value[key], fieldSchema, `${path}.${key}`, errors, request, Object.hasOwn(value, key));
    }
    if (schema.maxBytes !== undefined
        && Buffer.byteLength(JSON.stringify(value), 'utf8') > schema.maxBytes) {
      addError(errors, path, `must not exceed ${schema.maxBytes} UTF-8 bytes.`);
    }
    for (const refinement of schema.refinements ?? []) {
      const message = refinement.validate(value, request);
      if (message) addError(errors, refinement.path ?? path, message);
    }
    return;
  }

  if (schema.type === 'array') {
    if (!Array.isArray(value)) {
      addError(errors, path, 'must be an array.');
      return;
    }
    if (schema.minItems !== undefined && value.length < schema.minItems) {
      addError(errors, path, `must contain at least ${schema.minItems} items.`);
    }
    if (schema.maxItems !== undefined && value.length > schema.maxItems) {
      addError(errors, path, `must contain no more than ${schema.maxItems} items.`);
    }
    value.forEach((item, index) => {
      validateValue(item, schema.items, `${path}[${index}]`, errors, request);
    });
    return;
  }

  addError(errors, path, 'has an unsupported validation rule.');
}

export function validateRequest(schema) {
  return function requestValidation(request, _response, next) {
    const errors = [];
    for (const [part, partSchema] of Object.entries(schema)) {
      if (part === 'refinements') continue;
      validateValue(request[part], partSchema, part, errors, request);
    }

    for (const refinement of schema.refinements ?? []) {
      const message = refinement.validate(request);
      if (message) addError(errors, refinement.path ?? 'request', message);
    }

    if (errors.length) {
      return next(new ApplicationError('Request validation failed.', 400, undefined, errors));
    }
    return next();
  };
}
