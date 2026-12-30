// Offline-first synchronization engine (online/offline listeners + queue drain).
export function isOnline(): boolean {
  return typeof navigator !== 'undefined' ? navigator.onLine : true;
}
