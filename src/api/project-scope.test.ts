import { ApiClient, setProjectProvider } from "./client";
import { InfraApi } from "./infra";
import { NetworkExtrasApi } from "./network-extras";
import { VolumesApi } from "./volumes";

const select = (project: string) => setProjectProvider(() => project);
const fetchMock = vi.fn();
const urls = () => fetchMock.mock.calls.map((c) => String(c[0]));

describe("project of single-resource requests", () => {
  const client = new ApiClient();
  const infra = new InfraApi(client);
  const volumes = new VolumesApi(client);
  const extras = new NetworkExtrasApi(client);

  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ type: "sync", status: "Success", status_code: 200, metadata: {} }), { status: 200, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    select("all");
  });

  it("uses the resource's own project in all-projects mode", async () => {
    select("all");
    await infra.deleteImage("abc", "prod");
    await infra.deleteProfile("web", "prod");
    await infra.deleteNetwork("br0", "prod");
    await volumes.delete("data", "custom", "db1", "prod");
    await volumes.deleteSnapshot("data", "custom", "db1", "s1", "prod");
    await volumes.deleteBucket("data", "b1", "prod");
    await volumes.resize("data", "custom", "db1", "2GiB", "prod");
    await extras.deleteAcl("web", "prod");
    await extras.deleteZone("z", "prod");
    await extras.deleteAddressSet("s", "prod");
    await extras.deleteForward("br0", "10.0.0.1", "prod");
    await infra.deleteAlias("deb", "prod");
    expect(urls()).toHaveLength(13);
    for (const url of urls()) expect(url).toContain("project=prod");
  });

  it("keeps the selected project for existing resources, also when they are shared from default", async () => {
    select("staging");
    await infra.deleteNetwork("br0", "default");
    expect(urls()[0]).toContain("project=staging");
  });

  it("lists aliases of the chosen project", async () => {
    select("all");
    await infra.listAliases("prod");
    expect(urls()[0]).toBe("/1.0/images/aliases?project=prod&recursion=1");
  });
});
