/**
 * Admin RBAC catalogue — pure data, safe to import from `prisma/seed.ts` and
 * client components. Mirrors Laravel's `PermissionSeeder::permissionSet()` key
 * for key and `RoleSeeder`. `src/lib/rbac.ts` re-exports everything here.
 */

export const PERMISSIONS = [
  // Admin Management
  { key: "view_admins", name: "View Admins", category: "Admin Management", description: "View admin users list and details" },
  { key: "create_admins", name: "Create Admins", category: "Admin Management", description: "Create new admin users" },
  { key: "update_admins", name: "Update Admins", category: "Admin Management", description: "Edit admin users" },
  { key: "delete_admins", name: "Delete Admins", category: "Admin Management", description: "Delete admin users" },
  { key: "view_admin_roles", name: "View Admin Roles", category: "Admin Management", description: "View roles and permissions" },
  { key: "manage_admin_roles", name: "Manage Admin Roles", category: "Admin Management", description: "Create, update, delete roles and permissions" },
  // Clients
  { key: "view_clients", name: "View Clients", category: "Clients", description: "View clients list and details" },
  { key: "create_clients", name: "Create Clients", category: "Clients", description: "Create clients" },
  { key: "update_clients", name: "Update Clients", category: "Clients", description: "Edit clients" },
  { key: "delete_clients", name: "Delete Clients", category: "Clients", description: "Delete clients" },
  // Signing in as a customer is its own authority: it is not implied by being
  // able to read the clients list, and it is the most sensitive action here.
  { key: "impersonate_clients", name: "Impersonate Clients", category: "Clients", description: "Log in as a client user" },
  // Subscriptions
  { key: "view_subscriptions", name: "View Subscriptions", category: "Subscriptions", description: "View subscriptions" },
  { key: "manage_subscriptions", name: "Manage Subscriptions", category: "Subscriptions", description: "Manage subscriptions" },
  // Plans
  { key: "view_plans", name: "View Plans", category: "Plans", description: "View plans" },
  { key: "create_plans", name: "Create Plans", category: "Plans", description: "Create plans" },
  { key: "update_plans", name: "Update Plans", category: "Plans", description: "Edit plans" },
  { key: "delete_plans", name: "Delete Plans", category: "Plans", description: "Delete plans" },
  // Payment Gateways
  { key: "view_payment_gateways", name: "View Payment Gateways", category: "Payment Gateways", description: "View payment gateways" },
  { key: "manage_payment_gateways", name: "Manage Payment Gateways", category: "Payment Gateways", description: "Manage payment gateways" },
  // Email
  { key: "view_email_settings", name: "View Email Settings", category: "Email", description: "View email settings" },
  { key: "manage_email_settings", name: "Manage Email Settings", category: "Email", description: "Manage email settings" },
  // Currencies
  { key: "view_currencies", name: "View Currencies", category: "Currencies", description: "View currencies" },
  { key: "manage_currencies", name: "Manage Currencies", category: "Currencies", description: "Manage currencies" },
  // Languages
  { key: "view_languages", name: "View Languages", category: "Languages", description: "View languages/locales" },
  { key: "manage_languages", name: "Manage Languages", category: "Languages", description: "Manage languages/locales" },
  // Settings
  { key: "view_settings", name: "View Settings", category: "Settings", description: "View system settings" },
  { key: "manage_settings", name: "Manage Settings", category: "Settings", description: "Manage system settings" },
  // Integrations (third-party credential management)
  { key: "view_integrations", name: "View Integrations", category: "Integrations", description: "View integration configurations" },
  { key: "manage_integrations", name: "Manage Integrations", category: "Integrations", description: "Create, update and test third-party integration credentials" },
] as const

export type PermissionKey = (typeof PERMISSIONS)[number]["key"]

export const PERMISSION_KEYS: readonly PermissionKey[] = PERMISSIONS.map((p) => p.key)

/**
 * System roles (mirrors Laravel `RoleSeeder`). The port's super-admin role has
 * always been keyed `super-admin`; Laravel's `SUPER_ADMIN` spelling is accepted
 * too so an imported Laravel database keeps working.
 */
export const ROLE_SUPER_ADMIN = "super-admin"
export const SUPER_ADMIN_ROLE_KEYS: readonly string[] = ["super-admin", "super_admin", "SUPER_ADMIN"]

export const SYSTEM_ROLES = [
  { key: ROLE_SUPER_ADMIN, name: "Super Admin", description: "Full system access", is_system: true },
  { key: "ADMIN", name: "Admin", description: "Administrative access", is_system: false },
  { key: "SUPPORT", name: "Support", description: "View clients and subscriptions only", is_system: false },
] as const
