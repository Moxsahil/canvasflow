import { ForbiddenException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { users, type Database } from '@canvasflow/db';
import type { AuthenticatedUser } from './jwt.guard.js';

/**
 * Refuses a guest, with `message` saying what an account would let them do: a
 * guest's session is a share link's, with no account behind it to keep
 * anything in.
 */
export async function requireAccount(
  db: Database,
  user: AuthenticatedUser,
  message: string,
): Promise<void> {
  const [row] = await db
    .select({ isGuest: users.isGuest })
    .from(users)
    .where(eq(users.id, user.id));
  if (!row || row.isGuest) throw new ForbiddenException(message);
}
