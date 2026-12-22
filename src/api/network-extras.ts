import { ownerListParam, projectListParam, projectQuery, type ApiClient } from "./client";
import type { AsyncResponse, SyncResponse } from "./types";

export interface Acl {
  name: string;
  project?: string;
  description: string;
  egress: unknown[];
  ingress: unknown[];
  used_by: string[];
}

export interface Forward {
  listen_address: string;
  description: string;
}

export interface LoadBalancerBackend {
  name: string;
  description?: string;
  target_address: string;
  target_port?: string;
}

export interface LoadBalancerPort {
  description?: string;
  protocol: "tcp" | "udp";
  listen_port: string;
  target_backend: string[];
}

export interface LoadBalancer {
  listen_address: string;
  description: string;
  backends: LoadBalancerBackend[];
  ports: LoadBalancerPort[];
}

export interface NetworkPeer {
  name: string;
  description: string;
  target_project?: string;
  target_network?: string;
  status?: string;
}

export interface Lease {
  address: string;
  hostname: string;
  hwaddr: string;
  type: string;
  expires_at: string;
}

export interface Zone {
  name: string;
  project?: string;
  description: string;
  config?: Record<string, string>;
  used_by: string[];
}

export interface AddressSet {
  name: string;
  project?: string;
  description: string;
  addresses: string[];
  used_by: string[];
}

export type OpResponse = AsyncResponse | SyncResponse | null;

export class NetworkExtrasApi {
  constructor(private client: ApiClient) {}

  listAcls(project?: string): Promise<Acl[]> {
    return this.client.list<Acl>("/network-acls", project !== undefined ? { project } : projectListParam());
  }

  getAcl(name: string, project?: string): Promise<Acl> {
    return this.client.get<Acl>(`/network-acls/${name}${projectQuery(project)}`);
  }

  createAcl(body: { name: string; description?: string }, project?: string): Promise<OpResponse> {
    return this.client.post(`/network-acls${projectQuery(project)}`, body);
  }

  deleteAcl(name: string, project?: string): Promise<void> {
    return this.client.delete(`/network-acls/${name}${projectQuery(project)}`);
  }

  updateAcl(name: string, body: unknown, project?: string): Promise<OpResponse> {
    return this.client.patch(`/network-acls/${name}${projectQuery(project)}`, body);
  }

  listForwards(network: string, project?: string): Promise<Forward[]> {
    return this.client.list<Forward>(`/networks/${network}/forwards`, ownerListParam(project));
  }

  createForward(network: string, body: unknown, project?: string): Promise<OpResponse> {
    return this.client.post(`/networks/${network}/forwards${projectQuery(project)}`, body);
  }

  deleteForward(network: string, name: string, project?: string): Promise<void> {
    return this.client.delete(`/networks/${network}/forwards/${name}${projectQuery(project)}`);
  }

  listLoadBalancers(network: string, project?: string): Promise<LoadBalancer[]> {
    return this.client.list<LoadBalancer>(`/networks/${network}/load-balancers`, ownerListParam(project));
  }

  createLoadBalancer(network: string, body: LoadBalancer, project?: string): Promise<OpResponse> {
    return this.client.post(`/networks/${network}/load-balancers${projectQuery(project)}`, body);
  }

  deleteLoadBalancer(network: string, listenAddress: string, project?: string): Promise<void> {
    return this.client.delete(`/networks/${network}/load-balancers/${encodeURIComponent(listenAddress)}${projectQuery(project)}`);
  }

  listPeers(network: string, project?: string): Promise<NetworkPeer[]> {
    return this.client.list<NetworkPeer>(`/networks/${network}/peers`, ownerListParam(project));
  }

  createPeer(network: string, body: { name: string; description?: string; target_project: string; target_network: string }, project?: string): Promise<OpResponse> {
    return this.client.post(`/networks/${network}/peers${projectQuery(project)}`, body);
  }

  deletePeer(network: string, name: string, project?: string): Promise<void> {
    return this.client.delete(`/networks/${network}/peers/${name}${projectQuery(project)}`);
  }

  listLeases(network: string, project?: string): Promise<Lease[]> {
    return this.client.list<Lease>(`/networks/${network}/leases`, ownerListParam(project));
  }

  listZones(): Promise<Zone[]> {
    return this.client.list<Zone>("/network-zones", projectListParam());
  }

  updateZone(name: string, body: { description?: string; config?: Record<string, string> }, project?: string): Promise<OpResponse> {
    return this.client.patch(`/network-zones/${name}${projectQuery(project)}`, body);
  }

  createZone(body: { name: string; description?: string; config?: Record<string, string> }, project?: string): Promise<OpResponse> {
    return this.client.post(`/network-zones${projectQuery(project)}`, body);
  }

  deleteZone(name: string, project?: string): Promise<void> {
    return this.client.delete(`/network-zones/${name}${projectQuery(project)}`);
  }

  listAddressSets(): Promise<AddressSet[]> {
    return this.client.list<AddressSet>("/network-address-sets", projectListParam());
  }

  createAddressSet(body: { name: string; description?: string; addresses?: string[] }, project?: string): Promise<OpResponse> {
    return this.client.post(`/network-address-sets${projectQuery(project)}`, body);
  }

  updateAddressSet(name: string, body: { description?: string; addresses?: string[] }, project?: string): Promise<OpResponse> {
    return this.client.patch(`/network-address-sets/${name}${projectQuery(project)}`, body);
  }

  deleteAddressSet(name: string, project?: string): Promise<void> {
    return this.client.delete(`/network-address-sets/${name}${projectQuery(project)}`);
  }
}
