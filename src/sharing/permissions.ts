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
    tombstones: policy.permissions.includes('sync_deletions') ? (manifest.tombstones || []) : [],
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
  if (typeof manifest.shareId !== 'string' || manifest.shareId.length > 160 ||
      typeof manifest.ownerDeviceId !== 'string' || manifest.ownerDeviceId.length > 160 ||
      typeof manifest.libraryName !== 'string' || manifest.libraryName.length > 160 ||
      !manifest.createdAt || !Array.isArray(manifest.prompts) ||
      !Array.isArray(manifest.permissions) || !manifest.scope ||
      typeof manifest.totalAttachments !== 'number' || !Number.isSafeInteger(manifest.totalAttachments) || manifest.totalAttachments < 0) {
    throw new Error('The shared library manifest is incomplete or malformed.');
  }
  if (manifest.prompts.length > 100_000 || manifest.totalAttachments > 10_000) {
    throw new Error('This library share exceeds the supported prompt or attachment limit.');
  }
  if (manifest.categories !== undefined && (!Array.isArray(manifest.categories) || manifest.categories.length > 500 || manifest.categories.some(value => typeof value !== 'string' || value.length > 120))) throw new Error('The shared library contains invalid category metadata.');
  if (manifest.tombstones !== undefined && (!Array.isArray(manifest.tombstones) || manifest.tombstones.length > 100_000 || manifest.tombstones.some(item => !item || typeof item.originDeviceId !== 'string' || item.originDeviceId.length > 160 || !Number.isSafeInteger(item.originPromptId) || item.originPromptId < 0 || typeof item.deletedAt !== 'string' || !Number.isFinite(Date.parse(item.deletedAt))))) throw new Error('The shared library contains invalid deletion records.');
  if (manifest.collections !== undefined && (!Array.isArray(manifest.collections) || manifest.collections.length > 500 || manifest.collections.some(value => typeof value !== 'string' || value.length > 160))) throw new Error('The shared library contains invalid collection metadata.');
  const allowedPermissions: SharePermission[] = [
    'view_library', 'view_prompt_content', 'view_attachments', 'copy_prompts',
    'download_attachments', 'import_prompts', 'import_media', 'view_versions', 'sync_deletions',
  ];
  if (manifest.permissions.some(permission => !allowedPermissions.includes(permission))) {
    throw new Error('The shared library contains an unknown permission.');
  }
  const scope = manifest.scope as ShareScope;
  if (!scope || typeof scope !== 'object' || !['all', 'categories', 'collections', 'selected'].includes(scope.kind)) {
    throw new Error('The shared library has an invalid sharing scope.');
  }
  if (scope.kind === 'categories' && (!Array.isArray(scope.categories) || scope.categories.length > 100 || scope.categories.some(value => typeof value !== 'string' || value.length > 120))) {
    throw new Error('The shared library has an invalid category scope.');
  }
  if (scope.kind === 'collections' && (!Array.isArray(scope.collections) || scope.collections.length > 100 || scope.collections.some(value => typeof value !== 'string' || value.length > 160))) {
    throw new Error('The shared library has an invalid collection scope.');
  }
  if (scope.kind === 'selected' && (!Array.isArray(scope.promptIds) || scope.promptIds.length > 100_000 || scope.promptIds.some(value => !Number.isSafeInteger(value) || value < 0))) {
    throw new Error('The shared library has an invalid selected-prompt scope.');
  }
  const ids = new Set<number>();
  const transferNames = new Set<string>();
  let attachmentCount = 0;
  for (const prompt of manifest.prompts) {
    if (!prompt || !Number.isSafeInteger(prompt.id) || prompt.id < 0 || ids.has(prompt.id) ||
        typeof prompt.title !== 'string' || prompt.title.length > 500 ||
        typeof prompt.category !== 'string' || prompt.category.length > 120 ||
        (prompt.body !== undefined && (typeof prompt.body !== 'string' || prompt.body.length > 200_000)) ||
        !Array.isArray(prompt.attachments) || prompt.attachments.length > 50 ||
        (prompt.tags !== undefined && (!Array.isArray(prompt.tags) || prompt.tags.length > 100))) {
      throw new Error('The shared library contains an invalid prompt record.');
    }
    ids.add(prompt.id);
    for (const attachment of prompt.attachments) {
      attachmentCount++;
      if (!attachment || typeof attachment.id !== 'string' || typeof attachment.name !== 'string' ||
          attachment.name.length > 240 || !['image', 'video', 'other'].includes(attachment.mediaType) ||
          (attachment.size !== undefined && (!Number.isSafeInteger(attachment.size) || attachment.size < 0 || attachment.size > 512 * 1024 * 1024)) ||
          (attachment.transferName !== undefined && (!/^[a-z0-9][a-z0-9._-]{0,179}$/i.test(attachment.transferName) || attachment.transferName.includes('..')))) {
        throw new Error('The shared library contains an invalid attachment record.');
      }
      if (attachment.transferName) {
        if (transferNames.has(attachment.transferName)) throw new Error('The shared library contains duplicate transfer filenames.');
        transferNames.add(attachment.transferName);
      }
    }
  }
  if (attachmentCount !== manifest.totalAttachments) {
    throw new Error('The shared library attachment count does not match its manifest.');
  }
}
