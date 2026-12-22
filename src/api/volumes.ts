import { currentProject, projectListParam, projectQuery, type ApiClient } from "./client";
import type { StorageVolume, StorageVolumeDetail, AsyncResponse, SyncResponse } from "./types";

export type OpResponse = AsyncResponse | SyncResponse | null;

export interface CreateVolumeBody {
  name: string;
  type: "custom";
  content_type?: string;
  config?: Record<string, string>;
}

export class VolumesApi {
  constructor(private client: ApiClient) {}

  list(pool: string): Promise<StorageVolume[]> {
    return this.client.list<StorageVolume>(`/storage-pools/${pool}/volumes`, projectListParam());
  }

  get(pool: string, type: string, name: string): Promise<StorageVolumeDetail> {
    return this.client.get<StorageVolumeDetail>(`/storage-pools/${pool}/volumes/${type}/${name}${projectQuery()}`);
  }

  create(pool: string, body: CreateVolumeBody): Promise<OpResponse> {
    return this.client.post(`/storage-pools/${pool}/volumes${projectQuery()}`, body);
  }

  update(pool: string, type: string, name: string, body: unknown): Promise<OpResponse> {
    return this.client.put(`/storage-pools/${pool}/volumes/${type}/${name}${projectQuery()}`, body);
  }

  delete(pool: string, type: string, name: string): Promise<OpResponse> {
    return this.client.delete(`/storage-pools/${pool}/volumes/${type}/${name}${projectQuery()}`);
  }

  /** PUT replaces the whole volume configuration, so the current settings are sent back with the new size. */
  async resize(pool: string, type: string, name: string, size: string): Promise<OpResponse> {
    const current = await this.get(pool, type, name);
    return this.update(pool, type, name, { description: current.description ?? "", config: { ...current.config, size } });
  }

  rename(pool: string, type: string, name: string, newName: string): Promise<OpResponse> {
    return this.client.post(`/storage-pools/${pool}/volumes/${type}/${name}${projectQuery()}`, { name: newName });
  }

  async listSnapshots(pool: string, type: string, name: string): Promise<StorageVolumeDetail[]> {
    const list = await this.client.list<StorageVolumeDetail>(`/storage-pools/${pool}/volumes/${type}/${name}/snapshots`, { project: currentProject() });
    // The daemon names them "volume/snapshot", but every snapshot URL takes the last part only.
    return list.map((s) => ({ ...s, name: s.name.slice(s.name.lastIndexOf("/") + 1) }));
  }

  createSnapshot(pool: string, type: string, name: string, snapName: string): Promise<OpResponse> {
    return this.client.post(`/storage-pools/${pool}/volumes/${type}/${name}/snapshots${projectQuery()}`, {
      name: snapName,
    });
  }

  deleteSnapshot(pool: string, type: string, name: string, snap: string): Promise<OpResponse> {
    return this.client.delete(`/storage-pools/${pool}/volumes/${type}/${name}/snapshots/${snap}${projectQuery()}`);
  }

  restoreSnapshot(pool: string, type: string, name: string, snap: string): Promise<OpResponse> {
    return this.client.put(`/storage-pools/${pool}/volumes/${type}/${name}${projectQuery()}`, {
      restore: snap,
    });
  }

  /** Creates the volume from the file; it must not exist yet. */
  uploadIso(pool: string, name: string, file: Blob): Promise<OpResponse> {
    return this.client.postRaw(
      `/storage-pools/${pool}/volumes${projectQuery()}`,
      file,
      { "Content-Type": "application/octet-stream", "X-Incus-type": "iso", "X-Incus-name": name }
    );
  }

  listBuckets(pool: string): Promise<StorageVolumeDetail[]> {
    return this.client.list<StorageVolumeDetail>(`/storage-pools/${pool}/buckets`, projectListParam());
  }

  createBucket(pool: string, body: unknown): Promise<OpResponse> {
    return this.client.post(`/storage-pools/${pool}/buckets${projectQuery()}`, body);
  }

  deleteBucket(pool: string, name: string): Promise<void> {
    return this.client.delete(`/storage-pools/${pool}/buckets/${name}${projectQuery()}`);
  }
}
