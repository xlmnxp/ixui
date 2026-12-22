import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { DashboardPage } from "./dashboard";
import { operationsStore } from "../state/operations";
import { instancesStore } from "../state/instances";
import { failuresStore } from "../state/failures";
import { ApiError } from "../api/client";
import type { Instance } from "../api/types";

vi.mock("../api", () => ({
  serverApi: { info: vi.fn().mockResolvedValue({ environment: { server: "host1", server_version: "6.0.0", project: "default", server_clustered: true }, api_extensions: [], api_status: "stable", auth: "trusted" }) },
  infraApi: {
    listImages: vi.fn().mockResolvedValue([{ fingerprint: "abc" }]),
    listProfiles: vi.fn().mockResolvedValue([]),
    listNetworks: vi.fn().mockResolvedValue([]),
    listPools: vi.fn().mockResolvedValue([{ name: "fast", driver: "zfs", locations: ["node-1"], used_by: [] }]),
  },
  clusterApi: { listMembers: vi.fn().mockResolvedValue([{ server_name: "node-1", status: "Online", message: "" }]) },
  warningsApi: { list: vi.fn().mockResolvedValue([]) },
  resourcesApi: { getPoolResources: vi.fn().mockResolvedValue({ space: { used: 50, total: 100 } }) },
}));

const show = () => render(<MemoryRouter><DashboardPage /></MemoryRouter>);

describe("DashboardPage", () => {
  beforeEach(() => {
    operationsStore.setState([]);
    failuresStore.setState([]);
    instancesStore.setState({});
  });

  it("shows server info and resource counts", async () => {
    show();
    expect(await screen.findByText("host1")).toBeInTheDocument();
    expect(screen.getByText("Version 6.0.0")).toBeInTheDocument();
    expect(screen.getByTestId("dashboard-overview-table")).toBeInTheDocument();
    expect(screen.getByText("Images")).toBeInTheDocument();
    expect(screen.getByText("1 of 1 online")).toBeInTheDocument();
    expect(screen.getByRole("meter", { name: "fast on node-1" })).toHaveAttribute("aria-valuenow", "50");
  });

  it("says so when nothing needs attention", async () => {
    show();
    expect(await screen.findByText("Nothing needs attention.")).toBeInTheDocument();
  });

  it("lists problems with links to them", async () => {
    const { clusterApi } = await import("../api");
    vi.mocked(clusterApi.listMembers).mockResolvedValueOnce([{ server_name: "node-1", status: "Offline", message: "No heartbeat" }] as never);
    instancesStore.setState({ "default/bad": { name: "bad", project: "default", status: "Error", location: "node-9", type: "container" } as Instance });
    show();
    const list = await screen.findByTestId("attention-list");
    expect(within(list).getByRole("link", { name: "node-1 is offline" })).toHaveAttribute("href", "/members/node-1");
    expect(within(list).getByRole("link", { name: "bad is in an error state" })).toHaveAttribute("href", "/instances/bad?project=default");
    expect(screen.queryByText("Nothing needs attention.")).not.toBeInTheDocument();
  });

  it("never claims all is well when a check failed", async () => {
    const { warningsApi } = await import("../api");
    vi.mocked(warningsApi.list).mockRejectedValueOnce(new Error("timeout"));
    show();
    expect(await screen.findByText(/Could not check: warnings/)).toBeInTheDocument();
    expect(screen.queryByText("Nothing needs attention.")).not.toBeInTheDocument();
  });

  it("skips checks this user may not run", async () => {
    const { warningsApi } = await import("../api");
    vi.mocked(warningsApi.list).mockRejectedValueOnce(new ApiError(403, 403, "denied"));
    show();
    expect(await screen.findByText("Nothing needs attention.")).toBeInTheDocument();
  });

  it("shows recent operations with their target", () => {
    operationsStore.setState([{ id: "op1", class: "task", description: "Starting instance", status: "Failure", err: "boom", status_code: 400, created_at: "t", updated_at: "t", may_cancel: false, resources: { instances: ["/1.0/instances/db1"] } }]);
    show();
    expect(screen.getByText("Starting instance")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "db1" })).toHaveAttribute("href", "/instances/db1?project=default");
    expect(screen.getByText("boom")).toBeInTheDocument();
  });
});
