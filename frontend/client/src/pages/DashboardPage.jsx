import { useEffect, useState } from 'react';
import { ApiError } from '../services/api.js';
import { getDashboardOverview } from '../services/dashboardService.js';
import { useAuth } from '../context/AuthContext.jsx';

const TASK_STATUS_LABELS = {
  pending: 'Pending',
  in_progress: 'In progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

const ROLE_LABELS = {
  admin: 'Administrator view',
  sales_manager: 'Sales team view',
  sales_representative: 'Your assigned pipeline',
  marketing_manager: 'Marketing view',
};

function formatNumber(value) {
  return new Intl.NumberFormat().format(value);
}

function formatLabel(value) {
  return value
    .replaceAll('_', ' ')
    .replace(/\b\w/g, character => character.toUpperCase());
}

function MetricCard({ label, value, detail, accent }) {
  return (
    <article className={`dashboard-metric${accent ? ` dashboard-metric-${accent}` : ''}`}>
      <p>{label}</p>
      <strong>{formatNumber(value)}</strong>
      <span>{detail}</span>
    </article>
  );
}

function LeadStagesPanel({ stages, total }) {
  const entries = Object.entries(stages);
  const maximum = Math.max(...entries.map(([, count]) => count), 0);

  return (
    <section className="dashboard-panel">
      <div className="dashboard-panel-heading">
        <div>
          <p className="page-kicker">Pipeline</p>
          <h3>Leads by stage</h3>
        </div>
        <span className="dashboard-panel-total">{formatNumber(total)} leads</span>
      </div>
      {total === 0 ? (
        <p className="dashboard-empty">No leads in this dashboard scope yet.</p>
      ) : (
        <ul className="dashboard-bar-list" aria-label="Lead counts by stage">
          {entries.map(([stage, count]) => (
            <li className="dashboard-bar-row" key={stage}>
              <div className="dashboard-bar-label">
                <span>{formatLabel(stage)}</span>
                <strong>{formatNumber(count)}</strong>
              </div>
              <div
                className="dashboard-bar-track"
                role="img"
                aria-label={`${formatLabel(stage)}: ${formatNumber(count)} leads`}
              >
                <span style={{ width: maximum === 0 ? '0%' : `${(count / maximum) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function CompanyIntentPanel({ levels, total }) {
  const entries = Object.entries(levels);

  return (
    <section className="dashboard-panel">
      <div className="dashboard-panel-heading">
        <div>
          <p className="page-kicker">Accounts</p>
          <h3>Company intent</h3>
        </div>
        <span className="dashboard-panel-total">{formatNumber(total)} companies</span>
      </div>
      {total === 0 ? (
        <p className="dashboard-empty">No companies have been added yet.</p>
      ) : (
        <ul className="intent-list">
          {entries.map(([level, count]) => (
            <li className="intent-row" key={level}>
              <span className={`intent-dot intent-dot-${level}`} aria-hidden="true" />
              <span>{formatLabel(level)}</span>
              <strong>{formatNumber(count)}</strong>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function TaskSummaryPanel({ tasksByStatus, total }) {
  const entries = Object.entries(tasksByStatus);

  return (
    <section className="dashboard-panel">
      <div className="dashboard-panel-heading">
        <div>
          <p className="page-kicker">Workload</p>
          <h3>Task summary</h3>
        </div>
        <span className="dashboard-panel-total">{formatNumber(total)} visible tasks</span>
      </div>
      {total === 0 ? (
        <p className="dashboard-empty">No tasks are visible in your current scope.</p>
      ) : (
        <ul className="task-status-list">
          {entries.map(([status, count]) => (
            <li className="task-status-row" key={status}>
              <span>{TASK_STATUS_LABELS[status] ?? formatLabel(status)}</span>
              <strong>{formatNumber(count)}</strong>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function CampaignPerformancePanel({ campaigns }) {
  const topCampaigns = campaigns.slice(0, 4);

  return (
    <section className="dashboard-panel dashboard-campaign-panel">
      <div className="dashboard-panel-heading">
        <div>
          <p className="page-kicker">Marketing</p>
          <h3>Campaign performance</h3>
        </div>
        <span className="dashboard-panel-total">Attributed lead results</span>
      </div>
      {topCampaigns.length === 0 ? (
        <p className="dashboard-empty">No campaigns have been created yet.</p>
      ) : (
        <ul className="campaign-performance-list">
          {topCampaigns.map(campaign => (
            <li className="campaign-performance-row" key={campaign._id}>
              <div className="campaign-name-cell">
                <strong>{campaign.name}</strong>
                <span className={`campaign-status campaign-status-${campaign.status}`}>
                  {formatLabel(campaign.status)}
                </span>
              </div>
              <div className="campaign-result">
                <strong>{formatNumber(campaign.attributedLeads)}</strong>
                <span>attributed leads</span>
              </div>
              <div className="campaign-result">
                <strong>{formatNumber(campaign.conversionRate)}%</strong>
                <span>conversion</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function DashboardPage() {
  const { user } = useAuth();
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    setLoading(true);
    setError('');
    getDashboardOverview(user.role, { signal: controller.signal })
      .then(data => {
        if (active) setOverview(data);
      })
      .catch(requestError => {
        if (!active || controller.signal.aborted) return;
        setError(requestError instanceof ApiError
          ? requestError.message
          : 'Unable to load dashboard data. Check your connection and try again.');
      })
      .finally(() => {
        if (active && !controller.signal.aborted) setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [user.role, retry]);

  if (loading) {
    return (
      <section className="dashboard-page" aria-busy="true">
        <div className="dashboard-intro">
          <p className="page-kicker">MarketPulse workspace</p>
          <h2>Dashboard</h2>
          <p>Loading your latest CRM metrics…</p>
        </div>
        <div className="dashboard-loading-grid" aria-hidden="true">
          {Array.from({ length: 5 }, (_, index) => <div className="dashboard-loading-card" key={index} />)}
        </div>
        <div className="dashboard-loading-panel" aria-hidden="true" />
      </section>
    );
  }

  if (error || !overview) {
    return (
      <section className="dashboard-page">
        <div className="dashboard-intro">
          <p className="page-kicker">MarketPulse workspace</p>
          <h2>Dashboard</h2>
        </div>
        <div className="dashboard-error" role="alert">
          <strong>Dashboard data is unavailable</strong>
          <p>{error || 'The dashboard response was incomplete.'}</p>
          <button className="button button-primary" type="button" onClick={() => setRetry(value => value + 1)}>
            Try again
          </button>
        </div>
      </section>
    );
  }

  const tasks = Object.values(overview.tasksByStatus);
  const totalTasks = tasks.reduce((sum, count) => sum + count, 0);
  const openTasks = overview.tasksByStatus.pending + overview.tasksByStatus.in_progress;

  return (
    <section className="dashboard-page">
      <div className="dashboard-intro">
        <div>
          <p className="page-kicker">MarketPulse workspace</p>
          <h2>Dashboard</h2>
          <p>Your current CRM overview, based on the data available to your account.</p>
        </div>
        <span className="dashboard-role-badge">{ROLE_LABELS[overview.role] ?? 'CRM overview'}</span>
      </div>

      <div className="dashboard-metrics">
        <MetricCard label="Companies" value={overview.totalCompanies} detail="Accounts tracked" />
        <MetricCard
          label={overview.leadCountLabel}
          value={overview.totalLeads}
          detail={overview.role === 'sales_representative'
            ? 'Assigned to you'
            : overview.role === 'sales_manager'
              ? 'Assigned to the sales team'
              : 'Across the workspace'}
        />
        <MetricCard
          label="High-intent companies"
          value={overview.highIntentCompanies}
          detail="Intent score of 70 or higher"
          accent="intent"
        />
        <MetricCard label="Active campaigns" value={overview.activeCampaigns} detail="Currently active" />
        <MetricCard
          label="Visible tasks"
          value={totalTasks}
          detail={`${formatNumber(openTasks)} open · ${formatNumber(overview.tasksByStatus.completed)} completed`}
        />
      </div>

      <div className="dashboard-panels">
        <LeadStagesPanel stages={overview.leadsByStage} total={overview.totalLeads} />
        <CompanyIntentPanel levels={overview.companiesByIntentLevel} total={overview.totalCompanies} />
        <TaskSummaryPanel tasksByStatus={overview.tasksByStatus} total={totalTasks} />
        <CampaignPerformancePanel campaigns={overview.campaigns} />
      </div>
    </section>
  );
}

export default DashboardPage;
