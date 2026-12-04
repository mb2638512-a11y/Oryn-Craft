import {
  DEFAULT_VIEW_ONLY_PERMISSIONS,
  FULL_LIBRARY_PERMISSIONS,
  type LibrarySharePolicy,
  type SharePermission,
  type ShareScope,
  type SharedLibraryManifest,
  type SharedPromptRecord,
} from './types';

export function createViewOnlyPermissions(): SharePermission[] {
  return [...DEFAULT_VIEW_ONLY_PERMISSIONS];
}

export function createFullPermissions(): SharePermission[] {
  return [...FULL_LIBRARY_PERMISSIONS];
}

export function hasPermission(
  policy: Pick<LibrarySharePolicy, 'permissions' | 'revokedAt' | 'expiresAt' | 'maxUses' | 'uses'>,
  permission: SharePermission,
  now = Date.now(),
): boolean {
  if (policy.revokedAt) return false;
  if (policy.expiresAt && Date.parse(policy.expiresAt) <= now) return false;
  if (typeof policy.maxUses === 'number' && policy.uses >= policy.maxUses) return false;
  return policy.permissions.includes(permission);
}

export function isPromptInScope(
  prompt: Pick<SharedPromptRecord, 'id' | 'category' | 'collection'>,
  scope: ShareScope,
): boolean {
  switch (scope.kind) {
    case 'all':
      return true;
    case 'categories':
      return scope.categories.includes(prompt.category);
    case 'collections':
      return !!prompt.collection && scope.collections.includes(prompt.collection);
    case 'selected':
      return scope.promptIds.includes(prompt.id);
    default: {
      const exhaustive: never = scope;
      return exhaustive;
    }
  }
}

/**
 * Build a recipient-safe view of the library.
 * Fields are removed according to the granted policy before data is sent.
 */
export function filterManifestForPolicy(
  manifest: SharedLibraryManifest,
  policy: Pick<LibrarySharePolicy, 'scope' | 'permissions' | 'revokedAt' | 'expiresAt' | 'maxUses' | 'uses'>,
  now = Date.now(),
): SharedLibraryManifest {
  if (!hasPermission(policy, 'view_library', now)) {
    throw new Error('This library share is not active or does not grant library access.');
  }

  const canViewBody = hasPermission(policy, 'view_prompt_content', now);
  const canViewMedia = hasPermission(policy, 'view_attachments', now);
  const canViewVersions = hasPermission(policy, 'view_versions', now);

  const prompts = manifest.prompts
    .filter(prompt => isPromptInScope(prompt, policy.scope))
    .map(prompt => ({
      ...prompt,
      body: canViewBody ? prompt.body : undefined,
      attachments: canViewMedia ? prompt.attachments : [],
      versions: canViewVersions ? prompt.versions : undefined,
    }));

  return {
    ...manifest,
    scope: policy.scope,
    permissions: [...policy.permissions],
    prompts,
    totalAttachments: prompts.reduce((count, prompt) => count + prompt.attachments.length, 0),
  };
}

export function canImportSharedPrompts(
  policy: Pick<LibrarySharePolicy, 'permissions' | 'revokedAt' | 'expiresAt' | 'maxUses' | 'uses'>,
  includeMedia: boolean,
  now = Date.now(),
): boolean {
  if (!hasPermission(policy, 'import_prompts', now)) return false;
  return !includeMedia || hasPermission(policy, 'import_media', now);
}

export function assertManifestCompatible(value: unknown): asserts value is SharedLibraryManifest {
  if (!value || typeof value !== 'object') throw new Error('Invalid library share manifest.');
  const manifest = value as Partial<SharedLibraryManifest>;
  if (manifest.protocol !== 'adnan-library-share' || manifest.protocolVersion !== 1) {
    throw new Error('Unsupported library share protocol version.');
  }
  if (!manifest.shareId || !manifest.ownerDeviceId || !Array.isArray(manifest.prompts)) {
    throw new Error('The shared library manifest is incomplete.');
  }
  if (manifest.prompts.length > 100_000) {
    throw new Error('This library share exceeds the supported prompt limit.');
  }
  for (const prompt of manifest.prompts) {
    if (!prompt || typeof prompt.id !== 'number' || typeof prompt.title !== 'string' ||
        typeof prompt.category !== 'string' || !Array.isArray(prompt.attachments)) {
      throw new Error('The shared library contains an invalid prompt record.');
    }
  }
}
