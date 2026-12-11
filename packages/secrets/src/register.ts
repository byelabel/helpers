/**
 * `node --import @byelabel/secrets/register build/index.js`
 *
 * An ES module given to --import finishes, top-level await included, before the entry point
 * starts, so the secrets are in process.env before `@byelabel/utils/config` loads `.env` and
 * before any module reads its configuration. Cluster workers inherit the primary's environment,
 * so only the primary calls AWS. Any failure stops the process: a service must not boot on
 * missing or stale credentials.
 */
import cluster from 'node:cluster';
import { isNonEmptyArray } from '@byelabel/utils/validator';
import { loadSecrets } from './index.js';

if (!cluster.isWorker) {
  try {
    const { ids, keys, skipped } = await loadSecrets();

    if (isNonEmptyArray(ids)) {
      console.info(`Secrets loaded: ${keys.length} variable(s) from ${ids.join(', ')}`);
    }

    if (isNonEmptyArray(skipped)) {
      console.warn(`Secrets not applied, already set in the environment: ${skipped.join(', ')}`);
    }
  } catch (e: any) {
    console.error(`Secrets Manager: ${e?.message ?? e}`);
    process.exit(1);
  }
}
