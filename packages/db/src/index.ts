export * from './schema/index.js';
export * from './client.js';
export * from './env.js';

/**
 * Board authorization. Every service resolves access through this one module
 * rather than reimplementing the join — see resolveBoardAccess.
 */
export * from './access/board-access.js';
export * from './access/boards.js';
export * from './access/board-trash.js';
export * from './access/board-purge.js';
export * from './access/board-versions.js';
export * from './access/board-copies.js';
export * from './access/workspaces.js';
export * from './access/access-requests.js';
export * from './access/share-links.js';
export * from './access/board-roles.js';
export * from './access/users.js';
export * from './access/notifications.js';
export * from './access/notification-deliveries.js';
export * from './access/notification-facts.js';
export * from './access/board-activity.js';
export * from './access/sessions.js';
export * from './access/account-deletion.js';
export * from './access/account-purge.js';
export * from './access/account-restore.js';
export * from './access/library.js';
export * from './access/slide-templates.js';
export * from './access/workspace-invites.js';
export * from './access/workspace-members.js';
export * from './access/plans.js';
export * from './access/ai-usage.js';
export * from './access/storage-usage.js';
export * from './access/board-export.js';
export * from './access/link-previews.js';
export * from './access/board-embeds.js';
export * from './access/billing.js';
