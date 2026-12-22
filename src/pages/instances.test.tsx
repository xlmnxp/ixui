import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { InstancesPage } from "./instances";
import { instancesStore } from "../state/instances";
import type { Instance } from "../api/types";

function LocationProbe() {
  return <output data-testid="url">{useLocation().search}</output>;
}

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
    state: vi.fn().mockResolvedValue(null),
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
    await user.click(screen.getByRole("checkbox", { name: "Select default/web1" }));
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
    await user.click(screen.getByRole("checkbox", { name: "Select default/web1" }));
    await user.click(screen.getByRole("checkbox", { name: "Select default/db1" }));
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
    await user.click(screen.getByRole("checkbox", { name: "Select default/web1" }));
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
    await user.click(screen.getByRole("checkbox", { name: "Select default/web1" }));
    await user.click(screen.getByRole("checkbox", { name: "Select default/db1" }));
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
    await user.click(screen.getByRole("checkbox", { name: "Select default/web1" }));
    await user.click(screen.getByRole("checkbox", { name: "Select default/db1" }));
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
    await user.click(screen.getByRole("checkbox", { name: "Select default/web1" }));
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
    await user.click(screen.getByRole("checkbox", { name: "Select default/web1" }));
    await user.click(screen.getByRole("checkbox", { name: "Select default/db1" }));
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
    expect(screen.getByRole("checkbox", { name: "Select default/web1" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Select default/db1" })).not.toBeChecked();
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
    expect(screen.getByRole("dialog")).toHaveTextContent("db1, web1");
    expect(instancesApi.setState).not.toHaveBeenCalled();
    await user.click(screen.getByTestId("confirm-confirm"));
    await waitFor(() => expect(instancesApi.setState).toHaveBeenCalledTimes(2));
  });
});

describe("InstancesPage filters", () => {
  const show = async (list: Instance[], url = "/", props: { location?: string } = {}) => {
    const { instancesApi } = await import("../api");
    vi.mocked(instancesApi.list).mockResolvedValueOnce(list);
    render(<MemoryRouter initialEntries={[url]}><InstancesPage {...props} /><LocationProbe /></MemoryRouter>);
    await screen.findByTestId("instance-count");
  };
  const names = () => screen.getAllByTestId("row").map((r) => within(r).getByRole("link").textContent);
  const at = (name: string, status: string, location: string, type?: string) => ({ ...instance(name, status, type), location });
  const fleet = [at("web1", "Running", "node-1"), at("db1", "Stopped", "node-2"), at("win1", "Started", "node-2", "virtual-machine"), at("bad1", "Error", "node-1")];
  beforeEach(() => { vi.clearAllMocks(); window.localStorage.clear(); instancesStore.setState({}); });

  it("puts instances in Error first, then sorts by name", async () => {
    await show(fleet);
    expect(names()).toEqual(["bad1", "db1", "web1", "win1"]);
  });

  it("filters by text and keeps the filter in the URL without dropping the tab", async () => {
    await show(fleet, "/?tab=instances");
    await userEvent.type(screen.getByRole("searchbox", { name: "Filter instances" }), "WEB");
    expect(names()).toEqual(["web1"]);
    expect(screen.getByTestId("instance-count")).toHaveTextContent("1 of 4");
    expect(screen.getByTestId("url")).toHaveTextContent("?tab=instances&q=WEB");
  });

  it("restores filters from the URL and treats Started as Running", async () => {
    await show(fleet, "/?status=Running&member=node-2");
    expect(names()).toEqual(["win1"]);
    expect(screen.getByRole("combobox", { name: "Status" })).toHaveValue("Running");
  });

  it("filters by type", async () => {
    await show(fleet);
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Type" }), "virtual-machine");
    expect(names()).toEqual(["win1"]);
  });

  it("finds an instance by any of its IP addresses", async () => {
    const { instancesApi } = await import("../api");
    const address = (a: string) => ({ family: "inet", address: a, scope: "global" });
    vi.mocked(instancesApi.state).mockImplementation((name: string) =>
      Promise.resolve({ network: { eth0: { addresses: name === "web1" ? [address("10.0.0.5"), address("192.0.2.77")] : [] } } } as never));
    await show(fleet, "/?q=192.0.2.77");
    await waitFor(() => expect(names()).toEqual(["web1"]));
  });

  it("never acts on selected instances that the filter hides", async () => {
    const { instancesApi } = await import("../api");
    await show(fleet);
    await userEvent.click(screen.getByTestId("select-all"));
    await userEvent.type(screen.getByRole("searchbox"), "db1");
    await userEvent.click(screen.getByTestId("action-start"));
    await waitFor(() => expect(instancesApi.setState).toHaveBeenCalledTimes(1));
    expect(instancesApi.setState).toHaveBeenCalledWith("db1", "start", false, "default");
  });

  it("explains an empty result and clears the filters", async () => {
    await show(fleet, "/?q=nope&status=Stopped");
    expect(screen.getByText("No instances match these filters")).toBeInTheDocument();
    await userEvent.click(screen.getByTestId("filters-clear-empty"));
    expect(names()).toHaveLength(4);
    expect(screen.getByTestId("url")).toHaveTextContent(/^$/);
  });

  it("shows the cluster member, except on that member's own page", async () => {
    await show(fleet);
    expect(screen.getByTestId("th-member")).toBeInTheDocument();
    cleanup();
    await show(fleet, "/", { location: "node-1" });
    expect(screen.queryByTestId("th-member")).not.toBeInTheDocument();
  });
});
