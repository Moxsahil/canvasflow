import {
  pgTable,
  text,
  timestamp,
  uuid,
  pgEnum,
  bigint,
  boolean,
  index,
} from 'drizzle-orm/pg-core';
import { relations, sql } from 'drizzle-orm';
import { bytea } from './bytea.js';
import { users } from './users.js';
import { workspaces } from './workspaces.js';

export const boardVisibilityEnum = pgEnum('board_visibility', [
  'private',
  'workspace',
  'public-link',
]);

/**
 * The tag colour shown beside a board in the switcher.
 *
 * A closed set rather than a free hex value: the dots have to stay legible on
 * the sidebar's surface in both themes, and a fixed palette is what lets the
 * client own the actual colours. `gray` is the untagged default, so a board
 * that was never tagged still has a dot to render.
 */
export const boardColorEnum = pgEnum('board_color', [
  'red',
  'orange',
  'yellow',
  'green',
  'blue',
  'purple',
  'gray',
]);

export const boards = pgTable(
  'boards',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    ownerId: uuid('owner_id')
      .notNull()
      .references(() => users.id),
    visibility: boardVisibilityEnum('visibility').notNull().default('workspace'),
    color: boardColorEnum('color').notNull().default('gray'),
    thumbnailUrl: text('thumbnail_url'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    /**
     * Who put the board in the Recycle bin. Null for a board deleted before
     * anyone was recorded, and for one hidden by its owner's account deletion.
     */
    deletedBy: uuid('deleted_by').references(() => users.id, { onDelete: 'set null' }),
    /**
     * Set while the board is in the Recycle bin: when it is erased for good,
     * and until when it can be restored. Null for a live board, and for one
     * hidden by its owner's account deletion, which that deletion finishes or
     * undoes itself — so "in the Recycle bin" is exactly "this is set".
     */
    purgeAfter: timestamp('purge_after', { withTimezone: true }),
    /**
     * Put away, not gone: an archived board leaves the board lists and turns
     * read-only for everyone until it is unarchived. Nothing in it is removed.
     */
    archivedAt: timestamp('archived_at', { withTimezone: true }),
  },
  (table) => ({
    workspaceIdx: index('boards_workspace_id_idx').on(table.workspaceId),
    ownerIdx: index('boards_owner_id_idx').on(table.ownerId),
    // Composite index for the dashboard query: "boards in my workspaces, not deleted"
    workspaceDeletedIdx: index('boards_workspace_id_deleted_at_idx').on(
      table.workspaceId,
      table.deletedAt,
    ),
    // The nightly erase: "boards in the Recycle bin whose time is up".
    purgeAfterIdx: index('boards_purge_after_idx')
      .on(table.purgeAfter)
      .where(sql`${table.purgeAfter} is not null`),
  }),
);

/**
 * Earlier drawings of a board, for its version history.
 *
 * Written by the sync-server beside each save (see access/board-versions). The
 * newest row follows the board until it is ten minutes old or the drawing
 * rests, then stays as it was. `createdAt` is when it was started, and
 * `updatedAt` the save it holds.
 */
export const boardVersions = pgTable(
  'board_versions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    boardId: uuid('board_id')
      .notNull()
      .references(() => boards.id, { onDelete: 'cascade' }),
    /** Whose save this version holds. */
    authorId: uuid('author_id')
      .notNull()
      .references(() => users.id),
    /** A name somebody gave it; null for one saved by itself. */
    label: text('label'),
    /** Finished: the next save starts another version rather than writing over this one. */
    sealed: boolean('sealed').notNull().default(false),
    /** The drawing as gzipped JSON: its shapes, never its comments. */
    drawing: bytea('drawing').notNull(),
    /** SHA-256 of the drawing, so a save that changed nothing drawn adds no version. */
    contentHash: text('content_hash').notNull(),
    /** Length of `drawing`, compressed. */
    sizeBytes: bigint('size_bytes', { mode: 'number' }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    boardCreatedIdx: index('board_versions_board_id_created_at_idx').on(
      table.boardId,
      table.createdAt,
    ),
  }),
);

export const boardsRelations = relations(boards, ({ one, many }) => ({
  workspace: one(workspaces, {
    fields: [boards.workspaceId],
    references: [workspaces.id],
  }),
  owner: one(users, {
    fields: [boards.ownerId],
    references: [users.id],
  }),
  versions: many(boardVersions),
}));

export const boardVersionsRelations = relations(boardVersions, ({ one }) => ({
  board: one(boards, {
    fields: [boardVersions.boardId],
    references: [boards.id],
  }),
  author: one(users, {
    fields: [boardVersions.authorId],
    references: [users.id],
  }),
}));

export type BoardRow = typeof boards.$inferSelect;
export type NewBoardRow = typeof boards.$inferInsert;
export type BoardVersionRow = typeof boardVersions.$inferSelect;
