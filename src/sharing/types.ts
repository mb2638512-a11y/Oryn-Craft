/**
 * Library Connect domain contracts.
 *
 * Transport-neutral by design: the P2P adapter can be replaced without
 * changing the permission model or the local SQLite library.
 */
export type SharePermission =
  | 'view_library'
  | 'view_prompt_content'
  | 'view_attachments'
  | 'copy_prompts'
  | 'download_attachments'
  | 'import_prompts'
  | 'import_media'
  | 'view_versions'
  | 'sync_deletions';

export type ShareScope =
  | { kind: 'all' }
  | { kind: 'categories'; categories: string[] }
  | { kind: 'collections'; collections: string[] }
  | { kind: 'selected'; promptIds: number[] };

export type ConnectionRole = 'owner' | 'guest';

export type ConnectionStatus =
  | 'pending'
  | 'pairing'
  | 'connected'
  | 'disconnected'
  | 'revoked'
  | 'expired';

export interface LibrarySharePolicy {
  id: string;
  label: string;
  scope: ShareScope;
  permissions: SharePermission[];
  createdAt: string;
  expiresAt?: string;
  maxUses?: number;
  uses: number;
  revokedAt?: string;
}

export interface PairedDevice {
  id: string;
  displayName: string;
  publicKeyFingerprint: string;
  role: ConnectionRole;
  status: ConnectionStatus;
  pairedAt: string;
  lastSeenAt?: string;
  policyId?: string;
}

export interface SharedPromptAttachment {
  id: string;
  name: string;
  mediaType: 'image' | 'video' | 'other';
  size?: number;
  sha256?: string;
  /** Filename used by the AlterSend transfer offer; never a local absolute path. */
  transferName?: string;
}

export interface SharedPromptRecord {
  id: number;
  title: string;
  body?: string;
  negativePrompt?: string;
  /** ID of the shared image attachment selected as this prompt's cover. */
  coverAttachmentId?: string;
  category: string;
  tags: string[];
  collection?: string;
  favorite?: boolean;
  createdAt: string;
  updatedAt?: string;
  attachments: SharedPromptAttachment[];
  originDeviceId?: string;
  originPromptId?: number;
  syncUpdatedAt?: string;
  usedCount?: number;
  lastUsed?: string;
  versions?: Array<{
    title: string;
    body: string;
    category: string;
    tags: string[];
    negativePrompt?: string;
    createdAt: string;
  }>;
}

export interface SharedPromptTombstone {
  originDeviceId: string;
  originPromptId: number;
  deletedAt: string;
}

export interface SharedLibraryManifest {
  protocol: 'adnan-library-share';
  protocolVersion: 1;
  shareId: string;
  ownerDeviceId: string;
  libraryName: string;
  createdAt: string;
  scope: ShareScope;
  permissions: SharePermission[];
  prompts: SharedPromptRecord[];
  totalAttachments: number;
  categories?: string[];
  collections?: string[];
  tombstones?: SharedPromptTombstone[];
}

export interface TransferProgress {
  transferId: string;
  direction: 'send' | 'receive';
  status: 'queued' | 'connecting' | 'transferring' | 'paused' | 'completed' | 'failed' | 'cancelled';
  bytesTransferred: number;
  totalBytes: number;
  bytesPerSecond: number;
  completedFiles: number;
  totalFiles: number;
  error?: string;
}

export const DEFAULT_VIEW_ONLY_PERMISSIONS: SharePermission[] = [
  'view_library',
  'view_prompt_content',
];

export const FULL_LIBRARY_PERMISSIONS: SharePermission[] = [
  'view_library',
  'view_prompt_content',
  'view_attachments',
  'copy_prompts',
  'download_attachments',
  'import_prompts',
  'import_media',
  'view_versions',
  'sync_deletions',
];
