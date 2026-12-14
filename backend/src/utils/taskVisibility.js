import mongoose from 'mongoose';

const PRIVILEGED_TASK_ROLES = new Set(['admin', 'sales_manager']);

export function isPrivilegedTaskRole(role) {
  return PRIVILEGED_TASK_ROLES.has(role);
}

export function getTaskVisibilityFilter(user) {
  if (isPrivilegedTaskRole(user.role)) return {};

  const userId = new mongoose.Types.ObjectId(user.sub);
  return { $or: [{ createdBy: userId }, { assignedTo: userId }] };
}
