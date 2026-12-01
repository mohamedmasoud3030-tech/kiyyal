/**
 * A local stand-in for Supabase Auth, for browser journeys that must reach
 * owner-only screens. Owner authentication in this app is provider-verified
 * (`/auth/v1/user`), so the harness cannot reach those screens with the real
 * project's credentials. This server implements just the endpoints the app and
 * @supabase/ssr use, over HTTPS with a throwaway self-signed certificate,
 * because `supabasePublicConfiguration` only accepts plain HTTP in development.
 *
 * Test harness only: no product code, config or deployment is touched.
 */
import { spawnSync } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createServer, type Server } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createServerClient } from '@supabase/ssr';

export interface FakeAuthUser {
  readonly email: string;
  readonly password: string;
  /** Verified provider subject: the uuid the app maps to a local owner row. */
  readonly subject: string;
}

export interface FakeSupabaseAuth {
  readonly url: string;
  readonly publishableKey: string;
  readonly certificatePath: string;
  readonly users: readonly FakeAuthUser[];
  close(): Promise<void>;
}

const PUBLISHABLE_KEY = 'fake-publishable-key';
const JWT_SECRET = 'fake-supabase-jwt-secret';

function base64url(input: Buffer | string): string {
  return Buffer.from(input).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** HS256 JWT the ssr client can decode for expiry; the app never trusts it. */
function signAccessToken(subject: string, email: string, lifetimeSeconds = 3600): string {
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = base64url(JSON.stringify({
    sub: subject, email, aud: 'authenticated', role: 'authenticated', iat: now, exp: now + lifetimeSeconds,
  }));
  const signature = createHmac('sha256', JWT_SECRET).update(`${header}.${payload}`).digest('base64')
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${header}.${payload}.${signature}`;
}

function subjectFromBearer(header: string | undefined): string | null {
  const match = /^Bearer ([A-Za-z0-9._~+/=-]+)$/.exec(header ?? '');
  if (!match) return null;
  const parts = match[1]!.split('.');
  if (parts.length !== 3) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[1]!.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')) as { sub?: unknown };
    return typeof payload.sub === 'string' ? payload.sub : null;
  } catch {
    return null;
  }
}

function providerUser(user: FakeAuthUser): Record<string, unknown> {
  return {
    id: user.subject,
    aud: 'authenticated',
    role: 'authenticated',
    email: user.email,
    email_confirmed_at: '2026-01-01T00:00:00Z',
    phone: '',
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: {},
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    identities: [],
  };
}

function sessionPayload(user: FakeAuthUser): Record<string, unknown> {
  const lifetime = 3600;
  return {
    access_token: signAccessToken(user.subject, user.email, lifetime),
    token_type: 'bearer',
    expires_in: lifetime,
    expires_at: Math.floor(Date.now() / 1000) + lifetime,
    refresh_token: `refresh-${user.subject}`,
    user: providerUser(user),
  };
}

async function readBody(request: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk as Buffer));
  return Buffer.concat(chunks).toString('utf8');
}

function respond(response: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  response.writeHead(status, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(payload) });
  response.end(payload);
}

/** Generates a throwaway certificate; `openssl` ships with the CI image. */
function generateCertificate(): { keyPath: string; certificatePath: string } {
  const directory = mkdtempSync(join(tmpdir(), 'kayyal-fake-auth-'));
  const keyPath = join(directory, 'key.pem');
  const certificatePath = join(directory, 'cert.pem');
  const generated = spawnSync('openssl', [
    'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2',
    '-keyout', keyPath, '-out', certificatePath,
    '-subj', '/CN=localhost',
    '-addext', 'subjectAltName=DNS:localhost,IP:127.0.0.1',
  ], { stdio: 'pipe' });
  if (generated.status !== 0) {
    throw new Error(`could not generate the fake auth certificate: ${String(generated.stderr)}`);
  }
  return { keyPath, certificatePath };
}

export async function startFakeSupabaseAuth(users: readonly FakeAuthUser[]): Promise<FakeSupabaseAuth> {
  const { keyPath, certificatePath } = generateCertificate();
  const server: Server = createServer(
    { key: readFileSync(keyPath), cert: readFileSync(certificatePath) },
    (request, response) => {
      void (async () => {
        const url = new URL(request.url ?? '/', 'https://localhost');
        if (request.method === 'POST' && url.pathname === '/auth/v1/token') {
          const grant = url.searchParams.get('grant_type');
          const body = await readBody(request).catch(() => '');
          if (grant === 'password') {
            let credentials: { email?: string; password?: string } = {};
            try { credentials = JSON.parse(body) as { email?: string; password?: string }; } catch { credentials = {}; }
            const user = users.find(candidate => candidate.email === credentials.email && candidate.password === credentials.password);
            if (!user) {
              respond(response, 400, { error: 'invalid_grant', error_description: 'Invalid login credentials', msg: 'Invalid login credentials' });
              return;
            }
            respond(response, 200, sessionPayload(user));
            return;
          }
          if (grant === 'refresh_token') {
            let refresh: { refresh_token?: string } = {};
            try { refresh = JSON.parse(body) as { refresh_token?: string }; } catch { refresh = {}; }
            const user = users.find(candidate => `refresh-${candidate.subject}` === refresh.refresh_token);
            if (!user) {
              respond(response, 400, { error: 'invalid_grant', error_description: 'Invalid Refresh Token', msg: 'Invalid Refresh Token' });
              return;
            }
            respond(response, 200, sessionPayload(user));
            return;
          }
          respond(response, 400, { error: 'unsupported_grant_type', msg: 'unsupported grant type' });
          return;
        }
        if (request.method === 'GET' && url.pathname === '/auth/v1/user') {
          const subject = subjectFromBearer(request.headers.authorization);
          const user = users.find(candidate => candidate.subject === subject);
          if (!user) {
            respond(response, 401, { error: 'invalid_token', error_description: 'invalid JWT', msg: 'invalid JWT' });
            return;
          }
          respond(response, 200, providerUser(user));
          return;
        }
        if (request.method === 'POST' && url.pathname === '/auth/v1/logout') {
          response.writeHead(204);
          response.end();
          return;
        }
        respond(response, 404, { error: 'not_found', msg: `unsupported fake auth route ${request.method} ${url.pathname}` });
      })().catch(() => {
        if (!response.headersSent) respond(response, 500, { error: 'fake_auth_error' });
      });
    },
  );
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('fake auth server did not bind a port');
  return {
    url: `https://localhost:${address.port}`,
    publishableKey: PUBLISHABLE_KEY,
    certificatePath,
    users,
    async close() {
      server.close();
      await once(server, 'close').catch(() => undefined);
    },
  };
}

export interface MintedCookie {
  readonly name: string;
  readonly value: string;
}

/**
 * Signs a user in through the fake provider with the same ssr client the app
 * reads cookies with, so cookie names and chunking match exactly.
 */
export async function mintOwnerSessionCookies(fake: FakeSupabaseAuth, user: FakeAuthUser): Promise<MintedCookie[]> {
  const jar: { name: string; value: string }[] = [];
  const client = createServerClient(fake.url, fake.publishableKey, {
    cookies: {
      getAll: () => jar.map(cookie => ({ name: cookie.name, value: cookie.value })),
      setAll: (updates) => { for (const update of updates) jar.push({ name: update.name, value: update.value }); },
    },
  });
  const { error } = await client.auth.signInWithPassword({ email: user.email, password: user.password });
  if (error) throw new Error(`fake owner sign-in failed: ${error.message}`);
  if (jar.length === 0) throw new Error('fake owner sign-in produced no session cookie');
  return jar.map(cookie => ({ name: cookie.name, value: cookie.value }));
}
