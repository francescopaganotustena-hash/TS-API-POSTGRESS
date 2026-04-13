import type { LocalDataFile, LocalResourceSnapshot, SyncJob, SyncMeta, SyncResource } from "./_syncTypes";
import * as pgStore from "./_syncStorePostgres";

export interface LocalQueryResult {
  resource: SyncResource;
  count: number;
  updatedAt: string | null;
  data: Record<string, unknown>[];
}

export async function readLocalData(resource: SyncResource): Promise<LocalResourceSnapshot> {
  return pgStore.readLocalData(resource);
}

export async function queryLocalResource(
  resource: SyncResource,
  filters: Record<string, string>,
  pageNumber: number,
  pageSize: number
): Promise<LocalQueryResult> {
  return pgStore.queryLocalResource(resource, filters, pageNumber, pageSize);
}

export async function readAllLocalData(): Promise<LocalDataFile> {
  return pgStore.readAllLocalData();
}

export async function writeLocalResource(
  resource: SyncResource,
  rows: Record<string, unknown>[],
  syncTime = new Date().toISOString()
): Promise<LocalResourceSnapshot> {
  return pgStore.writeLocalResource(resource, rows, syncTime);
}

export async function writeLocalResourceChunked(
  resource: SyncResource,
  rowBatch: Record<string, unknown>[],
  syncTime: string,
  mode: "truncate" | "append" | "finalize"
): Promise<void> {
  return pgStore.writeLocalResourceChunked(resource, rowBatch, syncTime, mode);
}

export async function getLastSyncInfo(): Promise<SyncMeta> {
  return pgStore.getLastSyncInfo();
}

export async function updateSyncMeta(partial: Partial<SyncMeta>): Promise<SyncMeta> {
  return pgStore.updateSyncMeta(partial);
}

export async function getSyncJob(jobId: string): Promise<SyncJob | null> {
  return pgStore.getSyncJob(jobId);
}

export async function listSyncJobs(limit = 20): Promise<SyncJob[]> {
  return pgStore.listSyncJobs(limit);
}

export async function listActiveSyncJobs(limit = 20): Promise<SyncJob[]> {
  const jobs = await pgStore.listSyncJobs(limit);
  return jobs.filter((job) => job.status === "running" || job.status === "queued");
}

export async function saveSyncJob(job: SyncJob): Promise<SyncJob> {
  return pgStore.saveSyncJob(job);
}

export async function patchSyncJob(jobId: string, patch: Partial<SyncJob>): Promise<SyncJob | null> {
  return pgStore.patchSyncJob(jobId, patch);
}

export function clearJobCache(): void {
  pgStore.clearJobCache();
}

export async function clearAllSyncData(): Promise<{ deletedJobs: number; deletedRows: number; tablesCleared: string[] }> {
  return pgStore.clearAllSyncData();
}
