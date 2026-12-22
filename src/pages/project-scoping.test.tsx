import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { infraApi, instancesApi, networkExtrasApi, volumesApi } from "../api";
import { currentProjectStore, projectsStore } from "../state/projects";
import type { Project } from "../api/types";
import { AclsPage } from "./acls";
import { ImagesPage } from "./images";
import { AddressSetsPage, NetworkZonesPage } from "./network-zones";
import { NetworksPage } from "./networks";
import { ProfilesPage } from "./profiles";
import { StoragePage } from "./storage";

/** Every resource exists twice: same name, two projects. */
vi.mock("../api", () => {
  const twice = (o: object) => ["default", "prod"].map((project) => ({ ...o, project }));
  const ok = () => vi.fn().mockResolvedValue(null);
  return {
    infraApi: {
      listImages: vi.fn(async () => twice({ fingerprint: "abcdef1234567890", filename: "x", description: "Debian", public: false, created_at: "2026-01-01T00:00:00Z", size: 1, type: "container", properties: {} })),
      deleteImage: ok(), listAliases: vi.fn(async () => []),
      listProfiles: vi.fn(async () => twice({ name: "web", description: "", config: {}, devices: {}, used_by: [] })),
      getProfile: vi.fn(async () => ({ name: "web", description: "", config: {}, devices: {}, used_by: [] })),
      createProfile: ok(), updateProfile: ok(), deleteProfile: ok(),
      listNetworks: vi.fn(async () => twice({ name: "br0", description: "", type: "bridge", managed: true, used_by: [], status: "Created", config: {} })),
      deleteNetwork: ok(),
      listPools: vi.fn(async () => [{ name: "data", description: "", driver: "zfs", status: "Created", used_by: [] }]),
    },
    networkExtrasApi: {
      listAcls: vi.fn(async () => twice({ name: "web", description: "", config: {}, ingress: [], egress: [], used_by: [] })),
      deleteAcl: ok(),
      listZones: vi.fn(async () => twice({ name: "example.org", description: "", config: {} })), deleteZone: ok(),
      listAddressSets: vi.fn(async () => twice({ name: "office", description: "", addresses: [] })), deleteAddressSet: ok(),
    },
    volumesApi: {
      list: vi.fn(async () => twice({ name: "db1", type: "custom", content_type: "filesystem" })),
      delete: ok(),
    },
    operationsApi: { wait: vi.fn().mockResolvedValue({ status: "Success" }) },
    instancesApi: {
      list: vi.fn(async () => ["default", "prod", "shared"].map((project) => ({ name: "vm1", project, devices: {}, config: {}, profiles: [] }))),
      mergeUpdate: ok(),
    },
    serverApi: { metadata: vi.fn().mockResolvedValue({ configs: {} }) },
  };
});

const project = (name: string, config: Record<string, string> = {}) => ({ name, description: "", config, used_by: [] }) as unknown as Project;

/** The row that belongs to "prod". */
const prodRow = async () => {
  const cell = await screen.findByText("prod", { selector: "td *" });
  return within(cell.closest("tr")!);
};

describe("All projects: actions hit the project the row belongs to", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    currentProjectStore.setState("all");
    projectsStore.setState([project("default"), project("prod"), project("shared", { "features.storage.volumes": "false" })]);
  });
  afterEach(() => {
    currentProjectStore.setState("all");
    projectsStore.setState([]);
  });

  it.each([
    ["image", ImagesPage, () => infraApi.deleteImage, ["abcdef1234567890", "prod"]],
    ["profile", ProfilesPage, () => infraApi.deleteProfile, ["web", "prod"]],
    ["network", NetworksPage, () => infraApi.deleteNetwork, ["br0", "prod"]],
    ["ACL", AclsPage, () => networkExtrasApi.deleteAcl, ["web", "prod"]],
    ["zone", NetworkZonesPage, () => networkExtrasApi.deleteZone, ["example.org", "prod"]],
    ["address set", AddressSetsPage, () => networkExtrasApi.deleteAddressSet, ["office", "prod"]],
  ])("deletes the right %s and names its project", async (_noun, Page, method, args) => {
    const user = userEvent.setup();
    render(<Page />);
    await user.click((await prodRow()).getByRole("button", { name: /delete/i }));
    expect(screen.getByText(/in project prod/)).toBeInTheDocument();
    await user.click(screen.getByTestId("confirm-confirm"));
    await waitFor(() => expect(method()).toHaveBeenCalledWith(...args));
    expect(method()).toHaveBeenCalledTimes(1);
  });

  it("selects and bulk deletes only the ticked one of two same-named networks", async () => {
    const user = userEvent.setup();
    render(<NetworksPage />);
    await user.click((await prodRow()).getByRole("checkbox"));
    await user.click(screen.getByTestId("action-delete"));
    await user.click(screen.getByTestId("confirm-confirm"));
    await waitFor(() => expect(infraApi.deleteNetwork).toHaveBeenCalledWith("br0", "prod"));
    expect(infraApi.deleteNetwork).toHaveBeenCalledTimes(1);
  });

  it("deletes the right volume", async () => {
    const user = userEvent.setup();
    render(<StoragePage />);
    await user.click(await screen.findByTestId("pool-volumes-data"));
    await user.click((await prodRow()).getByTestId("volume-delete-db1"));
    await user.click(screen.getByTestId("confirm-confirm"));
    await waitFor(() => expect(volumesApi.delete).toHaveBeenCalledWith("data", "custom", "db1", "prod"));
  });

  it("offers only instances that can use the volume, and updates the one in its project", async () => {
    const user = userEvent.setup();
    render(<StoragePage />);
    await user.click(await screen.findByTestId("pool-volumes-data"));
    await user.click((await prodRow()).getByTestId("volume-attach-db1"));
    const select = await screen.findByTestId("attach-instance");
    await waitFor(() => expect(within(select).getAllByRole("option").map((o) => o.textContent)).toEqual(["Select an instance", "prod/vm1"]));
    await user.selectOptions(select, "prod/vm1");
    await user.click(screen.getByTestId("volume-attach-submit"));
    await waitFor(() => expect(instancesApi.mergeUpdate).toHaveBeenCalledWith("vm1", expect.anything(), "prod"));
  });

  it("creates in the project the user picks", async () => {
    const user = userEvent.setup();
    render(<ProfilesPage />);
    await user.click(await screen.findByTestId("profile-create-open"));
    await user.selectOptions(screen.getByTestId("target-project"), "prod");
    await user.type(screen.getByTestId("profile-name"), "new");
    await user.click(screen.getByTestId("step-next"));
    await user.click(screen.getByTestId("step-next"));
    await user.click(screen.getByTestId("step-submit"));
    await waitFor(() => expect(infraApi.createProfile).toHaveBeenCalledWith(expect.objectContaining({ name: "new" }), "prod"));
  });

  it("hides the Project column and picker while one project is selected", async () => {
    const user = userEvent.setup();
    act(() => currentProjectStore.setState("prod"));
    render(<ProfilesPage />);
    await user.click(await screen.findByTestId("profile-create-open"));
    expect(screen.queryByTestId("target-project")).toBeNull();
    expect(screen.queryByTestId("th-project")).toBeNull();
  });
});
