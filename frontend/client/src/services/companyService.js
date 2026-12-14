import { ApiError, apiRequest } from './api.js';

function readCompanyResponse(response) {
  const company = response?.data?.company;
  if (!company || typeof company._id !== 'string' || typeof company.name !== 'string') {
    throw new ApiError('The company response was incomplete.', 502);
  }
  return company;
}

export async function getCompanies({
  search = '',
  industry = '',
  companySize = '',
  sortBy = 'createdAt',
  sortOrder = 'desc',
  page = 1,
  limit = 10,
} = {}, { signal } = {}) {
  const query = new URLSearchParams();
  if (search.trim()) query.set('search', search.trim());
  if (industry.trim()) query.set('industry', industry.trim());
  if (companySize.trim()) query.set('companySize', companySize.trim());
  query.set('sortBy', sortBy);
  query.set('sortOrder', sortOrder);
  query.set('page', String(page));
  query.set('limit', String(limit));

  const response = await apiRequest(`/companies?${query}`, { signal });
  const pagination = response?.pagination;
  if (!Array.isArray(response?.data)
      || !pagination
      || !['total', 'page', 'limit', 'totalPages'].every(key => (
        Number.isSafeInteger(pagination[key]) && pagination[key] >= 0
      ))) {
    throw new ApiError('The company list response was incomplete.', 502);
  }

  return { companies: response.data, pagination };
}

export async function createCompany(company) {
  return readCompanyResponse(await apiRequest('/companies', {
    method: 'POST',
    body: company,
  }));
}

export async function updateCompany(id, company) {
  return readCompanyResponse(await apiRequest(`/companies/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: company,
  }));
}

export async function deleteCompany(id) {
  return apiRequest(`/companies/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
