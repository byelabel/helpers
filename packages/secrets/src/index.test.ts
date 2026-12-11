import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadSecrets, parseSecret, SecretsClient } from './index';

function fake(secrets: Record<string, unknown>): SecretsClient & { calls: string[] } {
  const calls: string[] = [];

  return {
    calls,
    async getSecretString(id: string) {
      calls.push(id);

      if (!(id in secrets)) {
        const e = new Error(`Secrets Manager can't find the specified secret.`);
        e.name = 'ResourceNotFoundException';
        throw e;
      }

      const value = secrets[id];

      return (typeof value === 'string') ? value : JSON.stringify(value);
    }
  };
}

function envFile(text: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'secrets-'));
  const path = join(dir, '.env');
  writeFileSync(path, text);

  return relative(process.cwd(), path);
}

describe('parseSecret', () => {
  it('reads a JSON object of variables, numbers and booleans as text', () => {
    expect(parseSecret('s', '{"A":"x","B":5,"C":true}')).toEqual({ A: 'x', B: '5', C: 'true' });
  });

  it('refuses plaintext, arrays, nested values and bad names', () => {
    expect(() => parseSecret('s', 'hunter2')).toThrow('not JSON');
    expect(() => parseSecret('s', '[1]')).toThrow('JSON object');
    expect(() => parseSecret('s', '{"A":{"b":1}}')).toThrow('key "A"');
    expect(() => parseSecret('s', '{"A":null}')).toThrow('key "A"');
    expect(() => parseSecret('s', '{"1A":"x"}')).toThrow('invalid variable name');
    expect(() => parseSecret('s', undefined)).toThrow('not JSON');
  });
});

describe('loadSecrets', () => {
  it('does nothing without AWS_SECRETS', async () => {
    const env: Record<string, string | undefined> = {};
    const client = fake({});

    expect(await loadSecrets({ env, client, envFile: envFile('A=1\n') })).toEqual({ ids: [], keys: [], skipped: [] });
    expect(client.calls).toEqual([]);
    expect(env).toEqual({});
  });

  it('applies secrets in order, the later one winning', async () => {
    const env: Record<string, string | undefined> = { AWS_SECRETS: 'shared, svc' };
    const client = fake({ shared: { DB_PASSWORD: 'a', REDIS_PASSWORD: 'r' }, svc: { DB_PASSWORD: 'b', USPS_WEBHOOK_SECRET: 'u' } });

    const result = await loadSecrets({ env, client, envFile: envFile('') });

    expect(result.ids).toEqual(['shared', 'svc']);
    expect(env.DB_PASSWORD).toBe('b');
    expect(env.REDIS_PASSWORD).toBe('r');
    expect(env.USPS_WEBHOOK_SECRET).toBe('u');
    expect(result.skipped).toEqual([]);
  });

  it('reads AWS_SECRETS from .env but never applies the rest of it', async () => {
    const env: Record<string, string | undefined> = {};
    const client = fake({ svc: { KEY: 'v' } });

    await loadSecrets({ env, client, envFile: envFile('AWS_SECRETS=svc\nOTHER=1\n') });

    expect(client.calls).toEqual(['svc']);
    expect(env).toEqual({ KEY: 'v' });
  });

  it('leaves a variable the environment already has, and reports it', async () => {
    const env: Record<string, string | undefined> = { AWS_SECRETS: 'svc', DB_HOST: 'host.docker.internal' };
    const client = fake({ svc: { DB_HOST: 'db.internal', KEY: 'v' } });

    const result = await loadSecrets({ env, client, envFile: envFile('') });

    expect(env.DB_HOST).toBe('host.docker.internal');
    expect(result.keys).toEqual(['KEY']);
    expect(result.skipped).toEqual(['DB_HOST']);
  });

  it('fails as a whole when one secret is missing, naming it', async () => {
    const env: Record<string, string | undefined> = { AWS_SECRETS: 'shared,missing' };
    const client = fake({ shared: { A: '1' } });

    await expect(loadSecrets({ env, client, envFile: envFile('') })).rejects.toThrow('Secret "missing" could not be read: ResourceNotFoundException');
    expect(env.A).toBeUndefined();
  });

  it('needs a region to reach AWS', async () => {
    const env: Record<string, string | undefined> = { AWS_SECRETS: 'svc' };

    await expect(loadSecrets({ env, envFile: envFile('') })).rejects.toThrow('AWS_REGION');
  });
});
