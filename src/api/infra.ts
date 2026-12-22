import { chosenProjectQuery, projectListParam, projectQuery, type ApiClient } from "./client";
import type { Image, ImageAlias, Profile, Network, StoragePool, StorageVolume, Project, AsyncResponse, SyncResponse } from "./types";

export type OpResponse = AsyncResponse | SyncResponse | null;

export class InfraApi {
  constructor(private client: ApiClient) {}

  listImages(project?: string): Promise<Image[]> {
    return this.client.list<Image>("/images", project !== undefined ? { project } : projectListParam());
  }

  deleteImage(fingerprint: string, project?: string): Promise<OpResponse> {
    return this.client.delete(`/images/${fingerprint}${projectQuery(project)}`);
  }

  pullImage(source: { alias: string; server: string; protocol?: string; filename?: string }, project?: string): Promise<OpResponse> {
    return this.client.post(`/images${chosenProjectQuery(project)}`, {
      filename: source.filename ?? source.alias,
      public: false,
      source: { type: "image", alias: source.alias, server: source.server, protocol: source.protocol ?? "simplestreams" },
    });
  }

  /** Aliases belong to one project; the daemon cannot list them for all projects at once. */
  listAliases(project?: string): Promise<ImageAlias[]> {
    const query = chosenProjectQuery(project);
    return this.client.get<ImageAlias[]>(`/images/aliases${query ? `${query}&` : "?"}recursion=1`);
  }

  createAlias(body: { name: string; target: string; description?: string }, project?: string): Promise<OpResponse> {
    return this.client.post(`/images/aliases${chosenProjectQuery(project)}`, body);
  }

  deleteAlias(name: string, project?: string): Promise<void> {
    return this.client.delete(`/images/aliases/${encodeURIComponent(name)}${chosenProjectQuery(project)}`);
  }

  listProfiles(project?: string): Promise<Profile[]> {
    return this.client.list<Profile>("/profiles", project !== undefined ? { project } : projectListParam());
  }

  getProfile(name: string, project?: string): Promise<Profile> {
    return this.client.get<Profile>(`/profiles/${name}${projectQuery(project)}`);
  }

  createProfile(body: { name: string; description?: string; config?: Record<string, string> }, project?: string): Promise<OpResponse> {
    return this.client.post(`/profiles${projectQuery(project)}`, body);
  }

  /** Replaces the whole profile: leaving out `devices` removes them. */
  updateProfile(name: string, body: { description: string; config: Record<string, string>; devices: Record<string, Record<string, string>> }, project?: string): Promise<OpResponse> {
    return this.client.put(`/profiles/${name}${projectQuery(project)}`, body);
  }

  deleteProfile(name: string, project?: string): Promise<void> {
    return this.client.delete(`/profiles/${name}${projectQuery(project)}`);
  }

  listNetworks(project?: string): Promise<Network[]> {
    return this.client.list<Network>("/networks", project !== undefined ? { project } : projectListParam());
  }

  getNetwork(name: string, project?: string): Promise<Network> {
    return this.client.get<Network>(`/networks/${name}${projectQuery(project)}`);
  }

  createNetwork(body: { name: string; type: string; description?: string; config?: Record<string, string> }, project?: string): Promise<OpResponse> {
    return this.client.post(`/networks${projectQuery(project)}`, body);
  }

  updateNetwork(name: string, body: { description?: string }, project?: string): Promise<OpResponse> {
    return this.client.put(`/networks/${name}${projectQuery(project)}`, body);
  }

  deleteNetwork(name: string, project?: string): Promise<void> {
    return this.client.delete(`/networks/${name}${projectQuery(project)}`);
  }

  listPools(): Promise<StoragePool[]> {
    return this.client.list<StoragePool>("/storage-pools", projectListParam());
  }

  createPool(body: { name: string; driver: string; description?: string; config?: Record<string, string> }): Promise<OpResponse> {
    return this.client.post(`/storage-pools${projectQuery()}`, body);
  }

  deletePool(name: string): Promise<void> {
    return this.client.delete(`/storage-pools/${name}${projectQuery()}`);
  }

  listPoolVolumes(pool: string, project?: string): Promise<StorageVolume[]> {
    return this.client.list<StorageVolume>(`/storage-pools/${pool}/volumes`, project !== undefined ? { project } : projectListParam());
  }

  deletePoolVolume(pool: string, name: string, project?: string): Promise<void> {
    return this.client.delete(`/storage-pools/${pool}/volumes/${name}${projectQuery(project)}`);
  }

  listProjects(): Promise<Project[]> {
    return this.client.list<Project>("/projects");
  }

  getProject(name: string): Promise<Project> {
    return this.client.get<Project>(`/projects/${name}`);
  }

  createProject(body: { name: string; description?: string; config?: Record<string, string> }): Promise<OpResponse> {
    return this.client.post(`/projects`, body);
  }

  deleteProject(name: string): Promise<void> {
    return this.client.delete(`/projects/${name}`);
  }

  projectState(name: string): Promise<unknown> {
    return this.client.get<unknown>(`/projects/${name}/state`);
  }

  updateProject(name: string, body: { description?: string; config?: Record<string, string> }): Promise<OpResponse> {
    return this.client.put(`/projects/${name}`, body);
  }

  updateNetworkConfig(name: string, body: { description?: string; config?: Record<string, string> }, project?: string): Promise<OpResponse> {
    return this.client.put(`/networks/${name}${projectQuery(project)}`, body);
  }

  updatePoolConfig(name: string, body: { config?: Record<string, string> }): Promise<OpResponse> {
    return this.client.put(`/storage-pools/${name}${projectQuery()}`, body);
  }
}
