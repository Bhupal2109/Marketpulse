import { useCallback, useEffect, useState } from 'react';
import CompanyFormDialog from '../components/CompanyFormDialog.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { ApiError } from '../services/api.js';
import {
  createCompany,
  deleteCompany,
  getCompanies,
  updateCompany,
} from '../services/companyService.js';

const EMPTY_FILTERS = { search: '', industry: '', companySize: '' };
const EMPTY_PAGINATION = { total: 0, page: 1, limit: 10, totalPages: 0 };

function getErrorMessage(error) {
  if (!(error instanceof ApiError)) {
    return 'Unable to reach the server. Check your connection and try again.';
  }
  if (error.errors.length > 0) {
    return `${error.message} ${error.errors.map(item => `${item.path}: ${item.message}`).join(' ')}`;
  }
  return error.message;
}

function intentLevel(score) {
  if (score >= 70) return 'high';
  if (score >= 40) return 'medium';
  return 'low';
}

function IntentBadge({ score }) {
  const level = intentLevel(score);
  const style = level === 'high'
    ? 'status-badge-success'
    : level === 'medium'
      ? 'status-badge-warning'
      : 'status-badge-low';

  return (
    <span className={`status-badge ${style}`}>
      {level[0].toUpperCase() + level.slice(1)} · {score}
    </span>
  );
}

function CompaniesPage() {
  const { user } = useAuth();
  const canManageCompanies = user?.role === 'admin' || user?.role === 'sales_manager';
  const [companies, setCompanies] = useState([]);
  const [pagination, setPagination] = useState(EMPTY_PAGINATION);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [success, setSuccess] = useState('');
  const [search, setSearch] = useState('');
  const [industry, setIndustry] = useState('');
  const [companySize, setCompanySize] = useState('');
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState('desc');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [refreshKey, setRefreshKey] = useState(0);
  const [companyDialog, setCompanyDialog] = useState(null);
  const [dialogError, setDialogError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    setLoading(true);
    setLoadError('');
    getCompanies({
      ...filters,
      sortBy,
      sortOrder,
      page,
      limit,
    }, { signal: controller.signal })
      .then(result => {
        if (!active) return;
        setCompanies(result.companies);
        setPagination(result.pagination);
      })
      .catch(error => {
        if (!active || controller.signal.aborted) return;
        setLoadError(getErrorMessage(error));
      })
      .finally(() => {
        if (active && !controller.signal.aborted) setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [filters, sortBy, sortOrder, page, limit, refreshKey]);

  const closeCompanyDialog = useCallback(() => {
    if (!saving) {
      setCompanyDialog(null);
      setDialogError('');
    }
  }, [saving]);

  function applyFilters(event) {
    event.preventDefault();
    setFilters({
      search: search.trim(),
      industry: industry.trim(),
      companySize: companySize.trim(),
    });
    setPage(1);
    setSuccess('');
  }

  function clearFilters() {
    setSearch('');
    setIndustry('');
    setCompanySize('');
    setFilters(EMPTY_FILTERS);
    setPage(1);
    setSuccess('');
  }

  function openCreateDialog() {
    setDialogError('');
    setCompanyDialog({ mode: 'create' });
  }

  function openEditDialog(company) {
    setDialogError('');
    setCompanyDialog({ mode: 'edit', company });
  }

  async function saveCompany(company) {
    setDialogError('');
    setSaving(true);
    try {
      if (companyDialog.mode === 'create') {
        const created = await createCompany(company);
        setSuccess(`${created.name} was created.`);
      } else {
        const updated = await updateCompany(companyDialog.company._id, company);
        setSuccess(`${updated.name} was updated.`);
      }
      setCompanyDialog(null);
      setRefreshKey(value => value + 1);
    } catch (error) {
      setDialogError(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;

    setDeleting(true);
    setDeleteError('');
    try {
      await deleteCompany(deleteTarget._id);
      setSuccess(`${deleteTarget.name} was deleted.`);
      setDeleteTarget(null);
      if (companies.length === 1 && page > 1) setPage(value => value - 1);
      setRefreshKey(value => value + 1);
    } catch (error) {
      setDeleteError(getErrorMessage(error));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section className="companies-page" aria-busy={loading}>
      <header className="companies-heading">
        <div>
          <p className="page-kicker">Accounts</p>
          <h2>Companies</h2>
          <p>Manage company records and review their intent scores.</p>
        </div>
        {canManageCompanies ? (
          <button className="button button-primary companies-create-button" type="button" onClick={openCreateDialog}>
            Add company
          </button>
        ) : (
          <span className="companies-read-only">View only</span>
        )}
      </header>

      {success && (
        <div className="companies-success" role="status">
          <span>{success}</span>
          <button type="button" onClick={() => setSuccess('')} aria-label="Dismiss success message">×</button>
        </div>
      )}

      <form className="companies-filters" onSubmit={applyFilters}>
        <div className="company-filter-field company-search-field">
          <label htmlFor="company-search">Search companies</label>
          <input
            id="company-search"
            type="search"
            placeholder="Search by company name"
            value={search}
            maxLength={200}
            onChange={event => setSearch(event.target.value)}
          />
        </div>
        <div className="company-filter-field">
          <label htmlFor="company-industry-filter">Industry</label>
          <input
            id="company-industry-filter"
            type="text"
            placeholder="Any industry"
            value={industry}
            maxLength={120}
            onChange={event => setIndustry(event.target.value)}
          />
        </div>
        <div className="company-filter-field">
          <label htmlFor="company-size-filter">Company size</label>
          <input
            id="company-size-filter"
            type="text"
            placeholder="Any size"
            value={companySize}
            maxLength={64}
            onChange={event => setCompanySize(event.target.value)}
          />
        </div>
        <div className="company-filter-actions">
          <button className="button button-primary" type="submit">Apply</button>
          <button className="button button-secondary" type="button" onClick={clearFilters}>Clear</button>
        </div>
      </form>

      <section className="companies-results" aria-label="Company results">
        <header className="companies-results-header">
          <div className="companies-count" aria-live="polite">
            {loading
              ? 'Loading companies…'
              : `${pagination.total.toLocaleString()} ${pagination.total === 1 ? 'company' : 'companies'}`}
          </div>
          <div className="companies-table-controls">
            <label className="company-control-label" htmlFor="company-sort">Sort by</label>
            <select
              id="company-sort"
              value={sortBy}
              onChange={event => {
                setSortBy(event.target.value);
                setPage(1);
              }}
            >
              <option value="createdAt">Date added</option>
              <option value="name">Name</option>
              <option value="intentScore">Intent score</option>
            </select>
            <button
              className="button button-secondary company-sort-order"
              type="button"
              aria-label={`Sort ${sortOrder === 'asc' ? 'descending' : 'ascending'}`}
              onClick={() => {
                setSortOrder(value => value === 'asc' ? 'desc' : 'asc');
                setPage(1);
              }}
            >
              {sortOrder === 'asc' ? 'Ascending ↑' : 'Descending ↓'}
            </button>
            <label className="company-control-label" htmlFor="company-page-size">Rows</label>
            <select
              id="company-page-size"
              value={limit}
              onChange={event => {
                setLimit(Number(event.target.value));
                setPage(1);
              }}
            >
              {[10, 25, 50, 100].map(size => <option key={size} value={size}>{size}</option>)}
            </select>
          </div>
        </header>

        {loadError ? (
          <div className="companies-list-error" role="alert">
            <strong>Companies could not be loaded</strong>
            <p>{loadError}</p>
            <button className="button button-secondary" type="button" onClick={() => setRefreshKey(value => value + 1)}>
              Try again
            </button>
          </div>
        ) : loading ? (
          <div className="companies-loading" role="status">Loading company records…</div>
        ) : companies.length === 0 ? (
          <div className="companies-empty">
            <strong>{pagination.total === 0 && !filters.search && !filters.industry && !filters.companySize
              ? 'No companies yet'
              : 'No companies match these filters'}</strong>
            <p>{pagination.total === 0 && !filters.search && !filters.industry && !filters.companySize
              ? 'Add a company to start organizing your accounts.'
              : 'Try changing your search or clearing the current filters.'}</p>
            {filters.search || filters.industry || filters.companySize ? (
              <button className="button button-secondary" type="button" onClick={clearFilters}>Clear filters</button>
            ) : null}
          </div>
        ) : (
          <div className="data-table-container companies-table-container">
            <table className="data-table companies-table">
              <thead>
                <tr>
                  <th scope="col">Company</th>
                  <th scope="col">Industry</th>
                  <th scope="col">Website</th>
                  <th scope="col">Size</th>
                  <th scope="col">Intent score</th>
                  {canManageCompanies && <th scope="col">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {companies.map(company => {
                  const score = Number.isFinite(company.intentScore) ? company.intentScore : 0;
                  return (
                    <tr key={company._id}>
                      <td className="company-name-cell">
                        <strong>{company.name}</strong>
                        <span>{company.location || 'Location not set'}</span>
                      </td>
                      <td>{company.industry || '—'}</td>
                      <td className="company-website-cell" title={company.website || undefined}>
                        {company.website || '—'}
                      </td>
                      <td>{company.companySize || '—'}</td>
                      <td><IntentBadge score={score} /></td>
                      {canManageCompanies && (
                        <td>
                          <div className="company-row-actions">
                            <button
                              className="button button-secondary"
                              type="button"
                              onClick={() => openEditDialog(company)}
                              aria-label={`Edit ${company.name}`}
                            >
                              Edit
                            </button>
                            <button
                              className="button button-danger"
                              type="button"
                              onClick={() => {
                                setDeleteError('');
                                setDeleteTarget(company);
                              }}
                              aria-label={`Delete ${company.name}`}
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <footer className="companies-pagination">
          <span>
            {pagination.totalPages > 0
              ? `Page ${pagination.page} of ${pagination.totalPages}`
              : 'No pages'}
          </span>
          <div>
            <button
              className="button button-secondary"
              type="button"
              disabled={loading || page <= 1}
              onClick={() => setPage(value => value - 1)}
            >
              Previous
            </button>
            <button
              className="button button-secondary"
              type="button"
              disabled={loading || page >= pagination.totalPages}
              onClick={() => setPage(value => value + 1)}
            >
              Next
            </button>
          </div>
        </footer>
      </section>

      {companyDialog && (
        <CompanyFormDialog
          key={`${companyDialog.mode}-${companyDialog.company?._id ?? 'new'}`}
          mode={companyDialog.mode}
          company={companyDialog.company}
          saving={saving}
          error={dialogError}
          onClose={closeCompanyDialog}
          onSubmit={saveCompany}
        />
      )}

      {deleteTarget && (
        <div className="company-dialog-backdrop">
          <section
            className="company-dialog company-delete-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-company-title"
            aria-describedby="delete-company-description"
          >
            <p className="page-kicker">Remove account</p>
            <h2 id="delete-company-title">Delete {deleteTarget.name}?</h2>
            <p id="delete-company-description">
              This permanently deletes the company record. Related records are not deleted.
            </p>
            {deleteError && <div className="company-form-alert" role="alert">{deleteError}</div>}
            <footer className="company-dialog-actions">
              <button
                className="button button-secondary"
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
              >
                Cancel
              </button>
              <button className="button button-danger" type="button" disabled={deleting} onClick={confirmDelete}>
                {deleting ? 'Deleting…' : 'Delete company'}
              </button>
            </footer>
          </section>
        </div>
      )}
    </section>
  );
}

export default CompaniesPage;
