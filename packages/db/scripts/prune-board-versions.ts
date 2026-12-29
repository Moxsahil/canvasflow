import { config } from 'dotenv';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
config({ path: resolve(dirname(fileURLToPath(import.meta.url)), '../../..', '.env') });
import { parseEnv } from '../src/env.js';
import { createClient } from '../src/client.js';
import { pruneBoardVersions } from '../src/access/board-versions.js';

/**
 * Remove versions of boards from further back than their workspace's plan
 * keeps, and thin older ones out to one a day. The rules are
 * `pruneBoardVersions`; this only connects it.
 *
 * Runs daily from .github/workflows/prune-verification-tokens.yml. Those logs
 * are public, so this prints a count and nothing else.
 *
 * Safe to re-run, and safe to run while the service is up.
 *
 * Usage:  pnpm --filter @canvasflow/db prune:board-versions
 */
async function main(): Promise<void> {
  const db = createClient(parseEnv().DATABASE_URL);
  console.log(`Pruned ${await pruneBoardVersions(db)} old board version(s).`);
}

main()
  .then(() => process.exit(0))
  .catch((error: unknown) => {
    // The message only: these logs are public.
    console.error(
      'Failed to prune board versions:',
      error instanceof Error ? error.message : 'unknown error',
    );
    process.exit(1);
  });
