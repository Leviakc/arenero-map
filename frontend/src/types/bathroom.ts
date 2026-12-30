export type Visibility = 'private' | 'friends' | 'public';

export type Cleanliness = 'limpio' | 'normal' | 'sucio';

export interface Bathroom {
  id: string;
  name: string;
  notes?: string;
  lat: number;
  lng: number;
  rollos: number;
  isFree: boolean;
  hasPaper: boolean;
  cleanliness: Cleanliness;
  visibility: Visibility;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
}

export type SyncOperation = 'upsert' | 'delete';

export interface SyncQueueItem {
  id?: number;
  entityId: string;
  operation: SyncOperation;
  payload: Bathroom;
  createdAt: string;
  retries: number;
}
