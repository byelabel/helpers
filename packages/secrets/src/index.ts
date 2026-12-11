import { isArray, isBoolean, isNonEmptyArray, isNonEmptyString, isNumber, isObject, isString, isUndefined } from '@byelabel/utils/validator';
import { parse } from 'dotenv';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Reads one secret's text. The default talks to AWS Secrets Manager; tests pass their own.
 */
export interface SecretsClient {
  getSecretString(id: string): Promise<string | undefined>;
}

export interface LoadSecretsOptions {
  // secret ids or ARNs, later ones win; default: AWS_SECRETS (comma-separated) from the environment, else from `envFile`
  ids?: string[];
  // default: AWS_REGION / AWS_DEFAULT_REGION from the environment, else from `envFile`
  region?: string;
  // read only for AWS_SECRETS / AWS_REGION, never applied; default `.env` in the working directory
  envFile?: string;
  // where the values go; default process.env
  env?: Record<string, string | undefined>;
  client?: SecretsClient;
}

export interface LoadSecretsResult {
  ids: string[];
  // names written to `env`
  keys: string[];
  // names left alone because the environment already had them
  skipped: string[];
}

const KEY = /^[A-Za-z_][A-Za-z0-9_]*$/;

function readEnvFile(path: string): Record<string, string> {
  try {
    return existsSync(path) ? parse(readFileSync(path)) : {};
  } catch {
    return {};
  }
}

function splitIds(value: string | undefined): string[] {
  return `${value ?? ''}`.split(',').map(id => id.trim()).filter(isNonEmptyString);
}

async function awsClient(region: string): Promise<SecretsClient> {
  const { SecretsManagerClient, GetSecretValueCommand } = await import('@aws-sdk/client-secrets-manager');

  const client = new SecretsManagerClient({
    region,
    maxAttempts: 3,
    requestHandler: {
      connectionTimeout: 5000,
      requestTimeout: 10000
    }
  });

  return {
    async getSecretString(id: string) {
      const { SecretString } = await client.send(new GetSecretValueCommand({ SecretId: id }));

      return SecretString;
    }
  };
}

/**
 * A secret is a JSON object of environment variables: `{"DB_PASSWORD": "…", "STRIPE_SECRET_KEY": "…"}`.
 * Numbers and booleans are written as text; anything else is refused rather than guessed.
 */
export function parseSecret(id: string, text: string | undefined): Record<string, string> {
  let data: unknown;

  try {
    data = JSON.parse(`${text ?? ''}`);
  } catch {
    throw new Error(`Secret "${id}" is not JSON (use key/value pairs, not plaintext or binary)`);
  }

  if (!isObject(data) || isArray(data)) {
    throw new Error(`Secret "${id}" must be a JSON object of environment variables`);
  }

  const result: Record<string, string> = {};

  for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
    if (!KEY.test(key)) {
      throw new Error(`Secret "${id}" has an invalid variable name "${key}"`);
    }

    if (isString(value) || isNumber(value) || isBoolean(value)) {
      result[key] = `${value}`;
    } else {
      throw new Error(`Secret "${id}" key "${key}" must be a string, number or boolean`);
    }
  }

  return result;
}

/**
 * Fetches the secrets and writes their values into `env`. They are applied before `.env` is read,
 * and dotenv never overrides a variable that is already set, so a secret beats `.env`; a variable
 * already in the real environment (docker compose `environment:`, the shell) beats the secret.
 * No ids configured ⇒ nothing happens, so development runs without AWS.
 */
export async function loadSecrets(options: LoadSecretsOptions = {}): Promise<LoadSecretsResult> {
  const env = options.env ?? process.env;
  const file = readEnvFile(join(process.cwd(), options.envFile ?? '.env'));

  const ids = options.ids ?? splitIds(env.AWS_SECRETS ?? file.AWS_SECRETS);

  if (!isNonEmptyArray(ids)) {
    return { ids: [], keys: [], skipped: [] };
  }

  let client = options.client;

  if (!client) {
    const region = [options.region, env.AWS_REGION, env.AWS_DEFAULT_REGION, file.AWS_REGION, file.AWS_DEFAULT_REGION].find(isNonEmptyString);

    if (!isNonEmptyString(region)) {
      throw new Error('AWS_SECRETS is set but AWS_REGION is not');
    }

    client = await awsClient(region);
  }

  const texts = await Promise.all(ids.map(async id => {
    try {
      return await client!.getSecretString(id);
    } catch (e: any) {
      throw new Error(`Secret "${id}" could not be read: ${e?.name ?? 'Error'}: ${e?.message ?? e}`);
    }
  }));

  const merged: Record<string, string> = {};

  ids.forEach((id, index) => Object.assign(merged, parseSecret(id, texts[index])));

  const keys: string[] = [];
  const skipped: string[] = [];

  for (const [key, value] of Object.entries(merged)) {
    if (!isUndefined(env[key])) {
      skipped.push(key);
    } else {
      env[key] = value;
      keys.push(key);
    }
  }

  return { ids, keys, skipped };
}
