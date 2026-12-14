export const CRM_ROLES = Object.freeze([
  'admin',
  'sales_manager',
  'sales_representative',
  'marketing_manager',
]);

export function hasRoleAccess(user, allowedRoles) {
  return Boolean(
    user
      && CRM_ROLES.includes(user.role)
      && Array.isArray(allowedRoles)
      && allowedRoles.includes(user.role),
  );
}
