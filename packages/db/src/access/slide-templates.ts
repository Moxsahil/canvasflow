import { and, desc, eq, sql } from 'drizzle-orm';
import type { Database } from '../client.js';
import { slideTemplates } from '../schema/slide-templates.js';
import { parseLibraryName } from './library.js';

/** Shapes in one template, its slides included. */
export const SLIDE_TEMPLATE_MAX_SHAPES = 5000;
/** One template's shapes as JSON. Inside the gateway's 2 MB request body. */
export const SLIDE_TEMPLATE_MAX_BYTES = 1.5 * 1024 * 1024;
/** Templates one account can keep. */
export const SLIDE_TEMPLATES_MAX = 50;
/** Everything one account's templates may come to. */
export const SLIDE_TEMPLATES_MAX_BYTES = 25 * 1024 * 1024;

/** A template as the list has it: without its shapes, which are read when it is picked. */
export interface SlideTemplateSummary {
  id: string;
  name: string;
  createdAt: string;
}

export interface SlideTemplateInput {
  name: string;
  shapes: unknown[];
  sizeBytes: number;
}

/**
 * What a request to keep a template may hold. The outline only, as for the
 * library: the editor decides what each shape is as it reads them back.
 */
export function parseSlideTemplateInput(
  body: unknown,
): { ok: true; value: SlideTemplateInput } | { ok: false; error: string } {
  if (typeof body !== 'object' || body === null) return { ok: false, error: 'Nothing to keep' };
  const { name, shapes } = body as { name?: unknown; shapes?: unknown };

  const parsedName = parseLibraryName(name);
  if (!parsedName.ok) return parsedName;
  if (!Array.isArray(shapes)) return { ok: false, error: 'A template needs at least one slide' };
  if (shapes.length > SLIDE_TEMPLATE_MAX_SHAPES) {
    return { ok: false, error: `A template holds at most ${SLIDE_TEMPLATE_MAX_SHAPES} shapes` };
  }
  let slides = false;
  for (const shape of shapes) {
    const kind =
      typeof shape === 'object' && shape !== null ? (shape as { kind?: unknown }).kind : undefined;
    if (typeof kind !== 'string') return { ok: false, error: 'That is not a shape' };
    if (kind === 'frame') slides = true;
  }
  if (!slides) return { ok: false, error: 'A template needs at least one slide' };

  const sizeBytes = Buffer.byteLength(JSON.stringify(shapes), 'utf8');
  if (sizeBytes > SLIDE_TEMPLATE_MAX_BYTES) {
    return { ok: false, error: 'Those slides are too large to keep as a template' };
  }
  return { ok: true, value: { name: parsedName.name, shapes, sizeBytes } };
}

const SUMMARY = {
  id: slideTemplates.id,
  name: slideTemplates.name,
  createdAt: slideTemplates.createdAt,
};

function toSummary(row: { id: string; name: string; createdAt: Date }): SlideTemplateSummary {
  return { ...row, createdAt: row.createdAt.toISOString() };
}

/** One person's templates, newest first. */
export async function listSlideTemplates(
  db: Database,
  ownerId: string,
): Promise<SlideTemplateSummary[]> {
  const rows = await db
    .select(SUMMARY)
    .from(slideTemplates)
    .where(eq(slideTemplates.ownerId, ownerId))
    .orderBy(desc(slideTemplates.createdAt));
  return rows.map(toSummary);
}

/** The shapes of a template of this person's. Null when they have none by that id. */
export async function readSlideTemplateShapes(
  db: Database,
  ownerId: string,
  id: string,
): Promise<unknown[] | null> {
  const [row] = await db
    .select({ shapes: slideTemplates.shapes })
    .from(slideTemplates)
    .where(and(eq(slideTemplates.id, id), eq(slideTemplates.ownerId, ownerId)));
  if (!row) return null;
  return Array.isArray(row.shapes) ? row.shapes : [];
}

/**
 * Keep a template, unless the account has as many, or as much, as it may. The
 * check and the write are not one statement, so two saves racing each other
 * can pass it together; the overshoot is one template at most.
 */
export async function createSlideTemplate(
  db: Database,
  ownerId: string,
  input: SlideTemplateInput,
): Promise<{ ok: true; template: SlideTemplateSummary } | { ok: false; reason: 'full' }> {
  const [held] = await db
    .select({
      n: sql<number>`count(*)::int`,
      bytes: sql<number>`coalesce(sum(${slideTemplates.sizeBytes}), 0)::int`,
    })
    .from(slideTemplates)
    .where(eq(slideTemplates.ownerId, ownerId));
  if (
    (held?.n ?? 0) >= SLIDE_TEMPLATES_MAX ||
    (held?.bytes ?? 0) + input.sizeBytes > SLIDE_TEMPLATES_MAX_BYTES
  ) {
    return { ok: false, reason: 'full' };
  }

  const [row] = await db
    .insert(slideTemplates)
    .values({ ownerId, ...input })
    .returning(SUMMARY);
  return { ok: true, template: toSummary(row!) };
}

/** Rename a template of this person's. Null when they have none by that id. */
export async function renameSlideTemplate(
  db: Database,
  ownerId: string,
  id: string,
  name: string,
): Promise<SlideTemplateSummary | null> {
  const [row] = await db
    .update(slideTemplates)
    .set({ name, updatedAt: new Date() })
    .where(and(eq(slideTemplates.id, id), eq(slideTemplates.ownerId, ownerId)))
    .returning(SUMMARY);
  return row ? toSummary(row) : null;
}

/** Remove a template of this person's. False when they have none by that id. */
export async function deleteSlideTemplate(
  db: Database,
  ownerId: string,
  id: string,
): Promise<boolean> {
  const rows = await db
    .delete(slideTemplates)
    .where(and(eq(slideTemplates.id, id), eq(slideTemplates.ownerId, ownerId)))
    .returning({ id: slideTemplates.id });
  return rows.length > 0;
}
