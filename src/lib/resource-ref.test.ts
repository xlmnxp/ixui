import { operationTargets, parseResource } from "./resource-ref";
import type { Operation } from "../api/types";

describe("parseResource", () => {
  it("links an instance in its project", () => {
    expect(parseResource("/1.0/instances/web1?project=prod")).toEqual({ kind: "Instance", name: "web1", project: "prod", to: "/instances/web1?project=prod" });
  });
  it("treats a missing project as default, as the daemon does", () => {
    expect(parseResource("/1.0/instances/web1")).toMatchObject({ project: "default", to: "/instances/web1?project=default" });
  });
  it("links a snapshot to its instance", () => {
    expect(parseResource("/1.0/instances/web1/snapshots/s1")).toMatchObject({ kind: "Snapshot", name: "web1/s1", to: "/instances/web1/snapshots?project=default" });
  });
  it("links cluster members", () => {
    expect(parseResource("/1.0/cluster/members/node-3")).toMatchObject({ kind: "Cluster member", name: "node-3", to: "/members/node-3" });
  });
  it("names volumes and shortens image fingerprints", () => {
    expect(parseResource("/1.0/storage-pools/fast/volumes/custom/data")).toMatchObject({ kind: "Volume", name: "data", to: "/?tab=storage" });
    expect(parseResource(`/1.0/images/${"ab".repeat(32)}`)).toMatchObject({ kind: "Image", name: "abababababab" });
  });
  it("describes unknown resources without a link and rejects junk", () => {
    const ref = parseResource("/1.0/network-integrations/ovn-ic");
    expect(ref).toMatchObject({ kind: "Network integration", name: "ovn-ic" });
    expect(ref?.to).toBeUndefined();
    for (const bad of ["", undefined, "/1.0", "/1.0/instances/%E0%A4%A"]) expect(parseResource(bad)).toBeNull();
  });
});

it("operationTargets puts instances first and drops duplicates", () => {
  const op = { resources: { images: ["/1.0/images/abc"], containers: ["/1.0/instances/web1"], instances: ["/1.0/instances/web1"] } } as unknown as Operation;
  expect(operationTargets(op).map((t) => t.name)).toEqual(["web1", "abc"]);
  expect(operationTargets({} as Operation)).toEqual([]);
});
