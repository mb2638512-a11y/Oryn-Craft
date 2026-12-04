import type { SharePermission, ShareScope } from './types';

export type StreamExpiry =
  | { kind: '1-minute' }
  | { kind: '1-day' }
  | { kind: '1-month' }
  | { kind: '1-year' }
  | { kind: 'never' }
  | { kind: 'custom'; durationMs: number };

export type StreamState = 'active' | 'paused' | 'expired' | 'revoked';

export interface LibraryStreamPolicy {
  id: string;
  label: string;
  createdAt: string;
  expiresAt: string | null;
  pausedAt?: string;
  remainingMsOnPause?: number | null;
  revokedAt?: string;
  scope: ShareScope;
  permissions: SharePermission[];
  revision: number;
}

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const MAX_CUSTOM_DURATION = 10 * 365 * DAY;

export function expiryDuration(expiry: StreamExpiry): number | null {
  switch (expiry.kind) {
    case '1-minute': return MINUTE;
    case '1-day': return DAY;
    case '1-month': return 30 * DAY;
    case '1-year': return 365 * DAY;
    case 'never': return null;
    case 'custom':
      if (!Number.isSafeInteger(expiry.durationMs) || expiry.durationMs < MINUTE || expiry.durationMs > MAX_CUSTOM_DURATION) {
        throw new Error('Custom stream duration must be between 1 minute and 10 years.');
      }
      return expiry.durationMs;
  }
}

export function createLibraryStreamPolicy(input: {
  id: string;
  label: string;
  scope: ShareScope;
  permissions: SharePermission[];
  expiry: StreamExpiry;
  now?: number;
}): LibraryStreamPolicy {
  if (!input.id.trim() || !input.label.trim()) throw new Error('A stream ID and name are required.');
  const now = input.now ?? Date.now();
  const duration = expiryDuration(input.expiry);
  return {
    id: input.id,
    label: input.label.trim().slice(0, 80),
    createdAt: new Date(now).toISOString(),
    expiresAt: duration === null ? null : new Date(now + duration).toISOString(),
    scope: input.scope,
    permissions: [...new Set(input.permissions)],
    revision: 1,
  };
}

export function getLibraryStreamState(policy: LibraryStreamPolicy, now = Date.now()): StreamState {
  if (policy.revokedAt) return 'revoked';
  if (policy.expiresAt && Date.parse(policy.expiresAt) <= now) return 'expired';
  if (policy.pausedAt) return 'paused';
  return 'active';
}

/** Pause delivery and freeze the remaining lifetime so a pause does not consume the owner's chosen duration. */
export function pauseLibraryStream(policy: LibraryStreamPolicy, now = Date.now()): LibraryStreamPolicy {
  if (getLibraryStreamState(policy, now) !== 'active') throw new Error('Only an active stream can be paused.');
  const remaining = policy.expiresAt ? Math.max(0, Date.parse(policy.expiresAt) - now) : null;
  return { ...policy, pausedAt: new Date(now).toISOString(), remainingMsOnPause: remaining, revision: policy.revision + 1 };
}

export function resumeLibraryStream(policy: LibraryStreamPolicy, now = Date.now()): LibraryStreamPolicy {
  if (getLibraryStreamState(policy, now) !== 'paused') throw new Error('Only a paused stream can be resumed.');
  const expiresAt = policy.remainingMsOnPause === null || policy.remainingMsOnPause === undefined
    ? null
    : new Date(now + policy.remainingMsOnPause).toISOString();
  const { pausedAt: _pausedAt, remainingMsOnPause: _remaining, ...rest } = policy;
  return { ...rest, expiresAt, revision: policy.revision + 1 };
}

export function revokeLibraryStream(policy: LibraryStreamPolicy, now = Date.now()): LibraryStreamPolicy {
  if (getLibraryStreamState(policy, now) === 'revoked') return policy;
  return { ...policy, revokedAt: new Date(now).toISOString(), revision: policy.revision + 1 };
}

export function assertLibraryStreamCanDeliver(policy: LibraryStreamPolicy, now = Date.now()): void {
  const state = getLibraryStreamState(policy, now);
  if (state !== 'active') throw new Error('This library stream is ' + state + '.');
}
