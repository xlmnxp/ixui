import { buildAttention } from "./attention";
import type { AttentionInput } from "./attention";
import type { ClusterMember, Instance } from "../api/types";
import type { Warning } from "../api/warnings";

const member = (server_name: string, status: string, message = "") => ({ server_name, status, message }) as ClusterMember;
const inst = (name: string, status: string, location = "node-1") => ({ name, status, location, project: "prod", type: "container" }) as Instance;
const warning = (uuid: string, over: Partial<Warning> = {}) => ({ uuid, status: "new", severity: "moderate", type: "Autostart failure", last_message: "boom", entity_url: "", project: "", ...over }) as Warning;
const failure = (instance: string, err: string) => ({ id: instance, instance, project: "prod", description: "Starting instance", err, at: "2026-01-01T00:00:00Z" });
const build = (over: Partial<AttentionInput>) => buildAttention({ members: [], instances: [], failures: [], warnings: [], usage: [], ...over });

describe("buildAttention", () => {
  it("is empty when everything is fine", () => {
    expect(build({ members: [member("node-1", "Online")], instances: [inst("a", "Running")], usage: [{ pool: "fast", used: 50, total: 100 }] })).toEqual([]);
  });

  it("reports an offline member once instead of each instance on it", () => {
    const items = build({
      members: [member("node-3", "Offline", "No heartbeat")],
      instances: [inst("a", "Error", "node-3"), inst("b", "Error", "node-3")],
      warnings: [warning("w1", { type: "Offline cluster member" })],
    });
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ tone: "danger", title: "node-3 is offline", to: "/members/node-3" });
    expect(items[0]!.detail).toContain("No heartbeat");
    expect(items[0]!.detail).toContain("2 instances");
  });

  it("explains a failed instance with its last failure, without listing it twice", () => {
    const items = build({ instances: [inst("a", "Error")], failures: [failure("a", "pool offline"), failure("b", "no space")] });
    expect(items.map((i) => i.title)).toEqual(["a is in an error state", "Starting instance failed on b"]);
    expect(items[0]).toMatchObject({ detail: "pool offline", to: "/instances/a?project=prod" });
  });

  it("flags pools that are filling up", () => {
    const items = build({ usage: [{ pool: "fast", member: "node-1", used: 96, total: 100 }, { pool: "slow", used: 86, total: 100 }, { pool: "ok", used: 84, total: 100 }, { pool: "none", used: 0, total: 0 }] });
    expect(items.map((i) => [i.tone, i.title])).toEqual([["danger", "Storage pool fast is 96% full on node-1"], ["warning", "Storage pool slow is 86% full"]]);
  });

  it("only counts new warnings and puts the most serious items first", () => {
    const items = build({ warnings: [warning("w1"), warning("w2", { status: "acknowledged" })], members: [member("node-2", "Evacuated"), member("node-3", "Offline")] });
    expect(items.map((i) => i.tone)).toEqual(["danger", "warning", "warning"]);
  });

  it("summarises long lists", () => {
    const items = build({ instances: Array.from({ length: 8 }, (_, i) => inst(`i${i}`, "Error")) });
    expect(items).toHaveLength(6);
    expect(items[5]).toMatchObject({ title: "3 more instances in an error state", to: "/?tab=instances&status=Error" });
  });
});
