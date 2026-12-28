import { index, integer, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { users } from './users.js';

/**
 * Slides someone saved from a board to start other presentations from. They
 * follow the account, as its library does, and go with it.
 *
 * `shapes` is what the library's column of the same name is: plain objects
 * whose outline the server checks, and which the editor rebuilds through its
 * sanitizer before any of it is drawn or reaches a board.
 */
export const slideTemplates = pgTable(
  'slide_templates',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    ownerId: uuid('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    shapes: jsonb('shapes').notNull(),
    /** The stored shapes' size as JSON, in bytes. */
    sizeBytes: integer('size_bytes').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    /** The list: an owner's templates, newest first. */
    ownerCreatedIdx: index('slide_templates_owner_created_idx').on(table.ownerId, table.createdAt),
  }),
);

export type SlideTemplateRow = typeof slideTemplates.$inferSelect;
