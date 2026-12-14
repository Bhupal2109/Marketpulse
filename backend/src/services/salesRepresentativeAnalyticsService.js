import Lead from '../models/Lead.js';
import Task from '../models/Task.js';
import User from '../models/User.js';

const LEAD_STAGES = Lead.schema.path('stage').enumValues;
const TASK_STATUSES = Task.schema.path('status').enumValues;

function createdAtFilter(startDate, endDate) {
  const filter = {};
  if (startDate) filter.$gte = startDate;
  if (endDate) filter.$lte = endDate;
  return filter;
}

function initializeRepresentative(user) {
  return {
    representative: { _id: user._id, name: user.name },
    leadsByStage: Object.fromEntries(LEAD_STAGES.map(stage => [stage, 0])),
    tasksByStatus: Object.fromEntries(TASK_STATUSES.map(status => [status, 0])),
    leadsCreatedOverTime: [],
    tasksCreatedOverTime: [],
  };
}

function trendRows(rows, field, representatives) {
  for (const row of rows) {
    const representative = representatives.get(String(row._id.representative));
    if (representative) representative[field].push({ date: row._id.date, count: row.count });
  }
}

function addLeadGroups(rows, representatives) {
  for (const row of rows) {
    const representative = representatives.get(String(row._id.representative));
    if (representative) representative.leadsByStage[row._id.stage] = row.count;
  }
}

function addTaskGroups(rows, representatives) {
  for (const row of rows) {
    const representative = representatives.get(String(row._id.representative));
    if (representative) representative.tasksByStatus[row._id.status] = row.count;
  }
}

function addPerformanceMetrics(representative) {
  representative.totalAssignedLeads = Object.values(representative.leadsByStage)
    .reduce((total, count) => total + count, 0);
  representative.convertedLeads = representative.leadsByStage.converted ?? 0;
  representative.leadConversionRate = representative.totalAssignedLeads === 0
    ? 0
    : Number(((representative.convertedLeads / representative.totalAssignedLeads) * 100).toFixed(2));
  representative.totalAssignedTasks = Object.values(representative.tasksByStatus)
    .reduce((total, count) => total + count, 0);
  representative.completedTasks = representative.tasksByStatus.completed ?? 0;
  return representative;
}

export async function getSalesRepresentativePerformance({
  representativeId,
  startDate,
  endDate,
} = {}) {
  const userFilter = { role: 'sales_representative' };
  if (representativeId) userFilter._id = representativeId;

  const users = await User.find(userFilter)
    .select('_id name')
    .sort({ name: 1, _id: 1 })
    .lean();
  const representativeIds = users.map(user => user._id);
  const dateFilter = createdAtFilter(startDate, endDate);
  const trendMatch = Object.keys(dateFilter).length ? [{ $match: { createdAt: dateFilter } }] : [];

  const [leadStats, taskStats] = await Promise.all([
    Lead.aggregate([
      { $match: { owner: { $in: representativeIds } } },
      {
        $facet: {
          stages: [
            { $group: { _id: { representative: '$owner', stage: '$stage' }, count: { $sum: 1 } } },
          ],
          trends: [
            ...trendMatch,
            {
              $group: {
                _id: {
                  representative: '$owner',
                  date: {
                    $dateToString: {
                      format: '%Y-%m-%d',
                      date: '$createdAt',
                      timezone: 'UTC',
                    },
                  },
                },
                count: { $sum: 1 },
              },
            },
            { $sort: { '_id.representative': 1, '_id.date': 1 } },
          ],
        },
      },
    ]),
    Task.aggregate([
      { $match: { assignedTo: { $in: representativeIds } } },
      {
        $facet: {
          statuses: [
            { $group: { _id: { representative: '$assignedTo', status: '$status' }, count: { $sum: 1 } } },
          ],
          trends: [
            ...trendMatch,
            {
              $group: {
                _id: {
                  representative: '$assignedTo',
                  date: {
                    $dateToString: {
                      format: '%Y-%m-%d',
                      date: '$createdAt',
                      timezone: 'UTC',
                    },
                  },
                },
                count: { $sum: 1 },
              },
            },
            { $sort: { '_id.representative': 1, '_id.date': 1 } },
          ],
        },
      },
    ]),
  ]);

  const representativeStats = new Map(
    users.map(user => [String(user._id), initializeRepresentative(user)]),
  );
  const leads = leadStats[0] ?? { stages: [], trends: [] };
  const tasks = taskStats[0] ?? { statuses: [], trends: [] };

  addLeadGroups(leads.stages, representativeStats);
  addTaskGroups(tasks.statuses, representativeStats);
  trendRows(leads.trends, 'leadsCreatedOverTime', representativeStats);
  trendRows(tasks.trends, 'tasksCreatedOverTime', representativeStats);

  return [...representativeStats.values()].map(addPerformanceMetrics);
}
