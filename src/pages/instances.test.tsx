import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { InstancesPage } from "./instances";
import type { Instance } from "../api/types";

function instance(name: string, status: string, type = "container"): Instance {
  return {
    name, status, type, description: "", created_at: "t", last_used_at: "t",
    config: {}, devices: {}, profiles: ["default"], project: "default", ephemeral: false,
  } as Instance;
}

vi.mock("../api", () => ({
  instancesApi: {
    list: vi.fn().mockResolvedValue([
      instance("web1", "Started"),
      instance("db1", "Stopped"),
    ]),
    setState: vi.fn().mockResolvedValue(null),
    delete: vi.fn().mockResolvedValue(undefined),
    copy: vi.fn().mockResolvedValue(null),
    createSnapshot: vi.fn().mockResolvedValue(null),
  },
  infraApi: { listImages: vi.fn().mockResolvedValue([]), listProfiles: vi.fn().mockResolvedValue([]), listNetworks: vi.fn().mockResolvedValue([]), listPools: vi.fn().mockResolvedValue([]) },
  operationsApi: { wait: vi.fn().mockResolvedValue({ status: "Success", status_code: 200 }) },
  api: { get: vi.fn() },
  eventStream: { connect: vi.fn(), onEvent: vi.fn() },
}));

describe("InstancesPage", () => {
  beforeEach(() => vi.clearAllMocks());

  it("lists instances with status badges", async () => {
    render(
      <MemoryRouter>
        <InstancesPage />
      </MemoryRouter>
    );
    expect(await screen.findByText("web1")).toBeInTheDocument();
    expect(screen.getByText("db1")).toBeInTheDocument();
    // Each row shows the instance icon with its status dot.
    expect(screen.getAllByTestId("instance-icon").length).toBe(2);
  });

  it("shows the project column in all-projects mode", async () => {
    const { instancesApi } = await import("../api");
    vi.mocked(instancesApi.list).mockResolvedValueOnce([
      instance("web1", "Started"),
      { ...instance("db1", "Stopped"), project: "prod" },
    ]);
    render(
      <MemoryRouter>
        <InstancesPage />
      </MemoryRouter>
    );
    expect(await screen.findByText("web1")).toBeInTheDocument();
    expect(screen.getByText("prod")).toBeInTheDocument();
    expect(screen.getAllByText("default").length).toBeGreaterThan(0);
  });

  it("starts selected instances", async () => {
    const user = userEvent.setup();
    const { instancesApi } = await import("../api");
    render(
      <MemoryRouter>
        <InstancesPage />
      </MemoryRouter>
    );
    await screen.findByText("web1");
    await user.click(screen.getAllByTestId("row-select")[0]!);
    await user.click(screen.getByTestId("action-start"));
    await waitFor(() => expect(instancesApi.setState).toHaveBeenCalledWith("web1", "start", false, "default"));
  });

  it("bulk start fans out to all selected instances", async () => {
    const user = userEvent.setup();
    const { instancesApi } = await import("../api");
    render(
      <MemoryRouter>
        <InstancesPage />
      </MemoryRouter>
    );
    await screen.findByText("web1");
    await user.click(screen.getAllByTestId("row-select")[0]!);
    await user.click(screen.getAllByTestId("row-select")[1]!);
    await user.click(screen.getByTestId("action-start"));
    await waitFor(() => expect(instancesApi.setState).toHaveBeenCalledWith("web1", "start", false, "default"));
    expect(instancesApi.setState).toHaveBeenCalledWith("db1", "start", false, "default");
  });

  it("bulk stop fans out to selected instances", async () => {
    const user = userEvent.setup();
    const { instancesApi } = await import("../api");
    render(
      <MemoryRouter>
        <InstancesPage />
      </MemoryRouter>
    );
    await screen.findByText("web1");
    await user.click(screen.getAllByTestId("row-select")[0]!);
    await user.click(screen.getByTestId("action-stop"));
    await waitFor(() => expect(instancesApi.setState).toHaveBeenCalledWith("web1", "stop", false, "default"));
  });

  it("bulk snapshot creates a snapshot per selected instance", async () => {
    const user = userEvent.setup();
    const { instancesApi } = await import("../api");
    render(
      <MemoryRouter>
        <InstancesPage />
      </MemoryRouter>
    );
    await screen.findByText("web1");
    await user.click(screen.getAllByTestId("row-select")[0]!);
    await user.click(screen.getAllByTestId("row-select")[1]!);
    await user.click(screen.getByTestId("action-snapshot"));
    await waitFor(() => expect(instancesApi.createSnapshot).toHaveBeenCalledTimes(2));
    expect(instancesApi.createSnapshot).toHaveBeenCalledWith("web1", expect.stringMatching(/^snap-/), false, "default");
  });

  it("keeps going and names the failures when one instance fails", async () => {
    const user = userEvent.setup();
    const { instancesApi } = await import("../api");
    const { toastStore } = await import("../components/toast");
    toastStore.setState([]);
    vi.mocked(instancesApi.setState).mockImplementation((name: string) =>
      name === "web1" ? Promise.reject(new Error("boom")) : Promise.resolve(null as never),
    );
    render(
      <MemoryRouter>
        <InstancesPage />
      </MemoryRouter>
    );
    await screen.findByText("web1");
    await user.click(screen.getAllByTestId("row-select")[0]!);
    await user.click(screen.getAllByTestId("row-select")[1]!);
    await user.click(screen.getByTestId("action-restart"));
    await user.click(screen.getByTestId("confirm-confirm"));
    await waitFor(() => expect(instancesApi.setState).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(toastStore.getState().some((t) => t.message.includes("1 of 2 — web1: boom"))).toBe(true));
    vi.mocked(instancesApi.setState).mockResolvedValue(null as never);
  });

  it("deletes with confirmation", async () => {
    const user = userEvent.setup();
    const { instancesApi } = await import("../api");
    render(
      <MemoryRouter>
        <InstancesPage />
      </MemoryRouter>
    );
    await screen.findByText("web1");
    await user.click(screen.getAllByTestId("row-select")[0]!);
    await user.click(screen.getByTestId("action-delete"));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.click(screen.getByTestId("confirm-confirm"));
    await waitFor(() => expect(instancesApi.delete).toHaveBeenCalledWith("web1", "default"));
  });

  it("navigates to overview from the row action", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/instances"]}>
        <Routes>
          <Route path="/instances" element={<InstancesPage />} />
          <Route path="/instances/:name" element={<div data-testid="detail-stub" />} />
        </Routes>
      </MemoryRouter>
    );
    await screen.findByText("web1");
    await user.click(screen.getByTestId("row-overview-web1"));
    expect(await screen.findByTestId("detail-stub")).toBeInTheDocument();
  });

  it("opens the copy dialog from the row action", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <InstancesPage />
      </MemoryRouter>
    );
    await screen.findByText("web1");
    await user.click(screen.getByTestId("row-copy-web1"));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Copy web1")).toBeInTheDocument();
  });

  it("copies an instance from the row action", async () => {
    const user = userEvent.setup();
    const { instancesApi } = await import("../api");
    render(
      <MemoryRouter>
        <InstancesPage />
      </MemoryRouter>
    );
    await screen.findByText("web1");
    await user.click(screen.getByTestId("row-copy-web1"));
    await user.type(screen.getByTestId("copy-name"), "web2");
    await user.click(screen.getByTestId("step-next"));
    await user.click(screen.getByTestId("step-next"));
    await user.click(screen.getByTestId("step-submit"));
    await waitFor(() => expect(instancesApi.copy).toHaveBeenCalledWith("web1", "web2", { live: false, sourceProject: "default", targetProject: "default" }));
  });

  async function selectBoth(user: ReturnType<typeof userEvent.setup>) {
    render(<MemoryRouter><InstancesPage /></MemoryRouter>);
    await screen.findByText("web1");
    await user.click(screen.getAllByTestId("row-select")[0]!);
    await user.click(screen.getAllByTestId("row-select")[1]!);
  }

  it("reports only real deletions and keeps the failed instance selected", async () => {
    const user = userEvent.setup();
    const { instancesApi } = await import("../api");
    const { toastStore } = await import("../components/toast");
    toastStore.setState([]);
    vi.mocked(instancesApi.delete).mockImplementation((name: string) =>
      name === "web1" ? Promise.reject(new Error("Instance is running")) : Promise.resolve(null));
    await selectBoth(user);
    await user.click(screen.getByTestId("action-delete"));
    expect(screen.getByRole("dialog")).toHaveTextContent(/Still running.*web1/);
    await user.click(screen.getByTestId("confirm-confirm"));
    await waitFor(() => expect(toastStore.getState()).toHaveLength(2));
    const messages = toastStore.getState().map((t) => t.message);
    expect(messages).toContain("Deleted 1 instance(s)");
    expect(messages.some((m) => m.includes("1 of 2 — web1: Instance is running"))).toBe(true);
    expect(screen.getAllByTestId("row-select")[0]).toBeChecked();
    expect(screen.getAllByTestId("row-select")[1]).not.toBeChecked();
    vi.mocked(instancesApi.delete).mockResolvedValue(null);
  });

  it("does not claim success when the delete operation fails in the background", async () => {
    const user = userEvent.setup();
    const { instancesApi, operationsApi } = await import("../api");
    const { toastStore } = await import("../components/toast");
    toastStore.setState([]);
    vi.mocked(instancesApi.delete).mockResolvedValue({ type: "async", status: "", status_code: 100, operation: "op1", metadata: null });
    vi.mocked(operationsApi.wait).mockResolvedValue({ status: "Failure", status_code: 400, err: "pool offline" } as never);
    await selectBoth(user);
    await user.click(screen.getByTestId("action-delete"));
    await user.click(screen.getByTestId("confirm-confirm"));
    await waitFor(() => expect(toastStore.getState()[0]?.message).toContain("2 of 2"));
    expect(toastStore.getState().some((t) => t.tone === "success")).toBe(false);
    vi.mocked(instancesApi.delete).mockResolvedValue(null);
    vi.mocked(operationsApi.wait).mockResolvedValue({ status: "Success", status_code: 200 } as never);
  });

  it.each(["stop", "restart"])("asks before a bulk %s and lists the targets", async (action) => {
    const user = userEvent.setup();
    const { instancesApi } = await import("../api");
    await selectBoth(user);
    await user.click(screen.getByTestId(`action-${action}`));
    expect(screen.getByRole("dialog")).toHaveTextContent("web1, db1");
    expect(instancesApi.setState).not.toHaveBeenCalled();
    await user.click(screen.getByTestId("confirm-confirm"));
    await waitFor(() => expect(instancesApi.setState).toHaveBeenCalledTimes(2));
  });
});
