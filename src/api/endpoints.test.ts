import { eventsUrl, instancesApi, infraApi, serverApi, operationsApi, clusterApi, certificatesApi, backupsApi, filesApi, resourcesApi, warningsApi, networkExtrasApi, volumesApi } from "./index";
import { setProjectProvider } from "./client";
import { fetchCatalog, type SimplestreamsCatalog } from "./simplestreams";

describe("API endpoints", () => {
  beforeEach(() => setProjectProvider(() => "default"));
  afterEach(() => vi.unstubAllGlobals());

  const jsonResponse = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

  it("instances logs list normalizes canonical log paths", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, { type: "sync", status_code: 200, metadata: ["/1.0/instances/web1/logs/qemu.log", "/1.0/instances/web1/logs/qemu.early.log"] }));
    vi.stubGlobal("fetch", fetchMock);
    const list = await instancesApi.listLogs("web1");
    expect(list).toEqual(["qemu.log", "qemu.early.log"]);
  });

  it("instances readLog encodes the file name", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, { type: "sync", status_code: 200, metadata: "raw log line" }));
    vi.stubGlobal("fetch", fetchMock);
    const content = await instancesApi.readLog("web1", "qemu.log");
    expect(content).toBe("raw log line");
    const [url] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/1.0/instances/web1/logs/qemu.log?project=default");
  });

  it("instances list hits recursion=1", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, [{ name: "web1", status: "Started" }]));
    vi.stubGlobal("fetch", fetchMock);
    await instancesApi.list();
    expect(fetchMock).toHaveBeenCalledWith("/1.0/instances?project=default&recursion=1", expect.anything());
  });

  it("instance update body includes devices", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, null));
    vi.stubGlobal("fetch", fetchMock);
    await instancesApi.update("web1", { devices: { eth0: { nictype: "bridged", parent: "br0" } } });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/1.0/instances/web1?project=default");
    expect(init?.method).toBe("PUT");
    expect(JSON.parse(init?.body as string)).toEqual({ devices: { eth0: { nictype: "bridged", parent: "br0" } } });
  });

  it("instance setState posts action", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, null));
    vi.stubGlobal("fetch", fetchMock);
    await instancesApi.setState("web1", "stop", true);
    const [, init] = fetchMock.mock.calls[0]!;
    expect(init?.method).toBe("PUT");
    expect(JSON.parse(init?.body as string)).toEqual({ action: "stop", force: true });
  });

  it("exec posts command, TERM env and wait-for-websocket", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, null));
    vi.stubGlobal("fetch", fetchMock);
    await instancesApi.exec("web1", ["/bin/sh"], true);
    const [, init] = fetchMock.mock.calls[0]!;
    expect(JSON.parse(init?.body as string)).toEqual({ command: ["/bin/sh"], interactive: true, environment: { TERM: "xterm" }, "wait-for-websocket": true });
  });

  it("vga console posts with type vga and force", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, null));
    vi.stubGlobal("fetch", fetchMock);
    await instancesApi.console("Win11", 80, 24);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/1.0/instances/Win11/console?project=default");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(init?.body as string)).toEqual({ width: 80, height: 24, type: "vga", force: true });
  });

  it("snapshot restore names the snapshot on the instance", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, null));
    vi.stubGlobal("fetch", fetchMock);
    await instancesApi.restoreSnapshot("web1", "snap1");
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/1.0/instances/web1?project=default");
    expect(init?.method).toBe("PUT");
    expect(JSON.parse(init?.body as string)).toEqual({ restore: "snap1" });
  });

  it("image pull posts simplestreams source", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, null));
    vi.stubGlobal("fetch", fetchMock);
    await infraApi.pullImage({ alias: "ubuntu/24.04", server: "https://images.linuxcontainers.org" });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/1.0/images?project=default");
    const body = JSON.parse(init?.body as string);
    expect(body.source).toEqual({ type: "image", alias: "ubuntu/24.04", server: "https://images.linuxcontainers.org", protocol: "simplestreams" });
  });

  it("projects list and pool volumes list", async () => {
    const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse(200, [{ name: "default" }])));
    vi.stubGlobal("fetch", fetchMock);
    await infraApi.listProjects();
    await infraApi.listPoolVolumes("default");
    expect(fetchMock.mock.calls[1]![0]).toBe("/1.0/storage-pools/default/volumes?project=default&recursion=1");
  });

  it("server info and operation wait", async () => {
    const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse(200, {})));
    vi.stubGlobal("fetch", fetchMock);
    await serverApi.info();
    await operationsApi.wait("op1");
    expect(fetchMock.mock.calls[0]![0]).toBe("/1.0");
    expect(fetchMock.mock.calls[1]![0]).toBe("/1.0/operations/op1");
  });

  it("server info returns the config from the sync metadata", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(200, {
        type: "sync",
        status: "Success",
        status_code: 200,
        metadata: { api_status: "Stable", config: { "core.https_address": "10.0.0.1:8443" } },
      })
    );
    vi.stubGlobal("fetch", fetchMock);
    const info = await serverApi.info();
    expect(info.config).toEqual({ "core.https_address": "10.0.0.1:8443" });
  });

  it("server updateConfig PUTs the config to /1.0", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, null));
    vi.stubGlobal("fetch", fetchMock);
    await serverApi.updateConfig({ "core.https_address": "10.0.0.1:8443" });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/1.0");
    expect(init?.method).toBe("PUT");
    expect(JSON.parse(init?.body as string)).toEqual({ config: { "core.https_address": "10.0.0.1:8443" } });
  });

  it("scopes requests to the current project", async () => {
    setProjectProvider(() => "prod");
    const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse(200, [])));
    vi.stubGlobal("fetch", fetchMock);
    await instancesApi.list();
    await infraApi.listImages();
    expect(fetchMock.mock.calls[0]![0]).toBe("/1.0/instances?project=prod&recursion=1");
    expect(fetchMock.mock.calls[1]![0]).toBe("/1.0/images?project=prod&recursion=1");
  });

  it("scopes instance create, update, and state to the current project", async () => {
    setProjectProvider(() => "prod");
    const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse(200, null)));
    vi.stubGlobal("fetch", fetchMock);
    await instancesApi.create({ name: "web1", type: "container" });
    await instancesApi.update("web1", { description: "x" });
    await instancesApi.state("web1");
    expect(fetchMock.mock.calls[0]![0]).toBe("/1.0/instances?project=prod");
    expect(fetchMock.mock.calls[1]![0]).toBe("/1.0/instances/web1?project=prod");
    expect(fetchMock.mock.calls[2]![0]).toBe("/1.0/instances/web1/state?project=prod");
  });

  it("create appends target and keeps project", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, null));
    vi.stubGlobal("fetch", fetchMock);
    await instancesApi.create({ name: "web1", type: "container" }, "incus-1");
    expect(fetchMock.mock.calls[0]![0]).toBe("/1.0/instances?project=default&target=incus-1");
  });

  it("cluster members list is not project-scoped", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, [{ server_name: "incus-1", url: "https://x", database: true, status: "Online", message: "", architecture: "x86_64" }]));
    vi.stubGlobal("fetch", fetchMock);
    await clusterApi.listMembers();
    expect(fetchMock).toHaveBeenCalledWith("/1.0/cluster/members?recursion=1", expect.anything());
  });

  it("server metadata is not project-scoped", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, { configs: [{ key: "limits.memory", description: "Memory limit" }] }));
    vi.stubGlobal("fetch", fetchMock);
    await serverApi.metadata();
    expect(fetchMock).toHaveBeenCalledWith("/1.0/metadata/configuration", expect.anything());
  });

  it("certificates token posts type client with description and expiry", async () => {
    const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse(200, null)));
    vi.stubGlobal("fetch", fetchMock);
    await certificatesApi.createToken("laptop", "2026-12-31T23:59:59Z");
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/1.0/certificates");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(init?.body as string)).toEqual({ type: "client", description: "laptop", expiry: "2026-12-31T23:59:59Z" });
  });

  it("backups create posts name and options", async () => {
    const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse(200, null)));
    vi.stubGlobal("fetch", fetchMock);
    await backupsApi.create("web1", "snap-before-deploy", { compression_algorithm: "gzip" });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/1.0/instances/web1/backups?project=default");
    expect(JSON.parse(init?.body as string)).toEqual({ name: "snap-before-deploy", compression_algorithm: "gzip" });
  });

  it("backups list is project-scoped with recursion=1", async () => {
    const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse(200, [{ name: "b1" }])));
    vi.stubGlobal("fetch", fetchMock);
    await backupsApi.list("web1");
    expect(fetchMock).toHaveBeenCalledWith("/1.0/instances/web1/backups?project=default&recursion=1", expect.anything());
  });

  it("files get URL encodes the path and project", async () => {
    const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse(200, "file contents")));
    vi.stubGlobal("fetch", fetchMock);
    await filesApi.get("web1", "/etc/nginx/conf.d/default.conf");
    expect(fetchMock).toHaveBeenCalledWith("/1.0/instances/web1/files?project=default&path=%2Fetc%2Fnginx%2Fconf.d%2Fdefault.conf", expect.anything());
  });

  it("files put overwrites an existing file via PUT with octet-stream", async () => {
    const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse(200, null)));
    vi.stubGlobal("fetch", fetchMock);
    await filesApi.put("web1", "/etc/motd", "hello world");
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/1.0/instances/web1/files?project=default&path=%2Fetc%2Fmotd");
    expect(init?.method).toBe("PUT");
    expect(init?.headers).toEqual({ "Content-Type": "application/octet-stream" });
    expect(init?.body).toBe("hello world");
  });

  it("files create posts to the full file path", async () => {
    const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse(200, null)));
    vi.stubGlobal("fetch", fetchMock);
    await filesApi.create("web1", "/etc/nginx/conf.d", "site.conf", "server {}");
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/1.0/instances/web1/files?project=default&path=%2Fetc%2Fnginx%2Fconf.d%2Fsite.conf");
    expect(init?.method).toBe("POST");
    expect(init?.headers).toEqual({ "Content-Type": "application/octet-stream" });
    expect(init?.body).toBe("server {}");
  });

  it("files mkdir posts to the full directory path", async () => {
    const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse(200, null)));
    vi.stubGlobal("fetch", fetchMock);
    await filesApi.mkdir("web1", "/srv", "uploads");
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/1.0/instances/web1/files?project=default&path=%2Fsrv%2Fuploads");
    expect(init?.method).toBe("POST");
    expect(init?.headers).toEqual({
      "Content-Type": "application/octet-stream",
      "X-Incus-Type": "directory",
    });
  });

  it("files read returns directory listings as name strings", async () => {
    const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse(200, { type: "sync", status_code: 200, metadata: ["etc", "motd"] })));
    vi.stubGlobal("fetch", fetchMock);
    const result = await filesApi.read("web1", "/");
    expect(result).toEqual(["etc", "motd"]);
  });

  it("files read returns raw content for files", async () => {
    const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(new Response("hello world", { status: 200 })));
    vi.stubGlobal("fetch", fetchMock);
    const result = await filesApi.read("web1", "/etc/motd");
    expect(result).toBe("hello world");
  });

  it("files downloadUrl builds an absolute path with the project", () => {
    expect(filesApi.downloadUrl("web1", "/etc/motd")).toBe("/1.0/instances/web1/files?project=default&path=%2Fetc%2Fmotd");
  });

  it("files APIs accept an explicit project override", async () => {
    const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse(200, null)));
    vi.stubGlobal("fetch", fetchMock);
    await filesApi.put("web1", "/etc/motd", "hi", "prod");
    expect(fetchMock).toHaveBeenCalledWith("/1.0/instances/web1/files?project=prod&path=%2Fetc%2Fmotd", expect.anything());
  });

  it("files stat reads type, size, and modified from HEAD headers", async () => {
    const fetchMock = vi.fn<typeof fetch>(() =>
      Promise.resolve(
        new Response(null, {
          status: 200,
          headers: { "x-incus-type": "file", "content-length": "42", "x-incus-modified": "2026-01-01T00:00:00Z" },
        })
      )
    );
    vi.stubGlobal("fetch", fetchMock);
    const stat = await filesApi.stat("web1", "/etc/motd");
    expect(stat).toEqual({ type: "file", size: 42, modified: "2026-01-01T00:00:00Z" });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/1.0/instances/web1/files?project=default&path=%2Fetc%2Fmotd");
    expect(init?.method).toBe("HEAD");
  });

  it("files stat normalizes unknown types and missing headers", async () => {
    const fetchMock = vi.fn<typeof fetch>(() =>
      Promise.resolve(new Response(null, { status: 200, headers: { "x-incus-type": "weird" } }))
    );
    vi.stubGlobal("fetch", fetchMock);
    const stat = await filesApi.stat("web1", "/etc/motd");
    expect(stat).toEqual({ type: null, size: null, modified: null });
  });

  it("files remove deletes with path and project", async () => {
    const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse(200, null)));
    vi.stubGlobal("fetch", fetchMock);
    await filesApi.remove("web1", "/etc/motd");
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/1.0/instances/web1/files?project=default&path=%2Fetc%2Fmotd");
    expect(init?.method).toBe("DELETE");
  });

  it("files put throws ApiError on failure", async () => {
    const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse(404, { error: "not found", error_code: 404 })));
    vi.stubGlobal("fetch", fetchMock);
    await expect(filesApi.put("web1", "/missing", "x")).rejects.toMatchObject({ status: 404, message: "not found" });
  });

  it("resources get is global and skips the project query", async () => {
    const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse(200, { cpu: { total: 8 }, memory: { total: 16000, used: 8000 } })));
    vi.stubGlobal("fetch", fetchMock);
    await resourcesApi.get();
    expect(fetchMock).toHaveBeenCalledWith("/1.0/resources", expect.anything());
  });

  it("member resources hit the global resources endpoint with target", async () => {
    const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse(200, { cpu: { total: 8 }, memory: { total: 16000, used: 8000 } })));
    vi.stubGlobal("fetch", fetchMock);
    await resourcesApi.getMemberResources("incus-1");
    expect(fetchMock).toHaveBeenCalledWith("/1.0/resources?target=incus-1", expect.anything());
  });

  it("warnings ack PUTs acknowledged status", async () => {
    const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse(200, null)));
    vi.stubGlobal("fetch", fetchMock);
    await warningsApi.ack("w-1");
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/1.0/warnings/w-1");
    expect(init?.method).toBe("PUT");
    expect(JSON.parse(init?.body as string)).toEqual({ status: "acknowledged" });
  });

  it("operations list and cancel", async () => {
    const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse(200, [])));
    vi.stubGlobal("fetch", fetchMock);
    await operationsApi.list();
    expect(fetchMock.mock.calls[0]![0]).toBe("/1.0/operations?project=default&recursion=1");
    await operationsApi.cancel("op1");
    const [url, init] = fetchMock.mock.calls[1]!;
    expect(url).toBe("/1.0/operations/op1");
    expect(init?.method).toBe("DELETE");
  });

  it("waits on an operation given its full response path", async () => {
    const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse(200, {})));
    vi.stubGlobal("fetch", fetchMock);
    await operationsApi.wait("/1.0/operations/abc123");
    expect(fetchMock.mock.calls[0]![0]).toBe("/1.0/operations/abc123");
    await operationsApi.wait("abc123");
    expect(fetchMock.mock.calls[1]![0]).toBe("/1.0/operations/abc123");
  });

  it("backups exportUrl returns the base-qualified download path", () => {
    expect(backupsApi.exportUrl("web1", "backup-1")).toBe("/1.0/instances/web1/backups/backup-1/export?project=default");
  });

  it("simplestreams catalog follows index path and parses products", async () => {
    const indexJson = {
      format: "index:1.0",
      index: {
        images: {
          path: "streams/v1/images.json",
          products: ["ubuntu-24.04-default-amd64"],
        },
      },
    };
    const imagesJson = {
      format: "products:1.0",
      products: {
        "ubuntu-24.04-default-amd64": {
          os: "ubuntu",
          release: "24.04",
          version: "24.04",
          arch: "amd64",
          variants: {
            default: {
              items: {
                "rootfs.tar.xz": { path: "ubuntu/24.04/default/amd64/rootfs.tar.xz", size: 123456, fingerprint: "fpr1" },
                "disk1.img": { path: "ubuntu/24.04/default/amd64/disk1.img", size: 654321, fingerprint: "fpr2" },
              },
            },
          },
        },
      },
    };
    const fetchMock = vi.fn<typeof fetch>((input) => {
      const url = String(input);
      if (url.endsWith("index.json")) return Promise.resolve(jsonResponse(200, indexJson));
      return Promise.resolve(jsonResponse(200, imagesJson));
    });
    vi.stubGlobal("fetch", fetchMock);
    const catalog: SimplestreamsCatalog = await fetchCatalog("https://images.example");
    expect(fetchMock.mock.calls[0]![0]).toBe("https://images.example/streams/v1/index.json");
    expect(fetchMock.mock.calls[1]![0]).toBe("https://images.example/streams/v1/images.json");
    const product = catalog.products["ubuntu-24.04-default-amd64"]!;
    expect(product.os).toBe("ubuntu");
    expect(product.release).toBe("24.04");
    expect(product.variant).toBe("default");
    expect(product.arch).toBe("amd64");
    expect(product.itemTypes).toEqual(["rootfs.tar.xz", "disk1.img"]);
    expect(product.size).toBe(123456);
    expect(product.path).toBe("ubuntu/24.04/default/amd64/rootfs.tar.xz");
    expect(product.fingerprints).toEqual(["fpr1", "fpr2"]);
  });

  describe("network extras", () => {
    it("ACL list is project-scoped with recursion=1", async () => {
      const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse(200, [{ name: "acl1" }])));
      vi.stubGlobal("fetch", fetchMock);
      await networkExtrasApi.listAcls();
      expect(fetchMock).toHaveBeenCalledWith("/1.0/network-acls?project=default&recursion=1", expect.anything());
    });

    it("ACL get, create, delete, and update hit the right endpoints", async () => {
      const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse(200, null)));
      vi.stubGlobal("fetch", fetchMock);
      await networkExtrasApi.getAcl("acl1");
      await networkExtrasApi.createAcl({ name: "acl1", description: "web" });
      await networkExtrasApi.deleteAcl("acl1");
      await networkExtrasApi.updateAcl("acl1", { egress: [], ingress: [] });
      expect(fetchMock.mock.calls[0]![0]).toBe("/1.0/network-acls/acl1?project=default");
      expect(fetchMock.mock.calls[1]![0]).toBe("/1.0/network-acls?project=default");
      expect(JSON.parse(fetchMock.mock.calls[1]![1]!.body as string)).toEqual({ name: "acl1", description: "web" });
      expect(fetchMock.mock.calls[2]![0]).toBe("/1.0/network-acls/acl1?project=default");
      expect(fetchMock.mock.calls[2]![1]!.method).toBe("DELETE");
      expect(fetchMock.mock.calls[3]![0]).toBe("/1.0/network-acls/acl1?project=default");
      expect(fetchMock.mock.calls[3]![1]!.method).toBe("PATCH");
      expect(JSON.parse(fetchMock.mock.calls[3]![1]!.body as string)).toEqual({ egress: [], ingress: [] });
    });

    it("forwards list, create, and delete", async () => {
      const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse(200, [{ listen_address: "10.0.0.1" }])));
      vi.stubGlobal("fetch", fetchMock);
      await networkExtrasApi.listForwards("net1");
      await networkExtrasApi.createForward("net1", { listen_address: "10.0.0.1", description: "fwd" });
      await networkExtrasApi.deleteForward("net1", "10.0.0.1");
      expect(fetchMock.mock.calls[0]![0]).toBe("/1.0/networks/net1/forwards?project=default&recursion=1");
      expect(fetchMock.mock.calls[1]![0]).toBe("/1.0/networks/net1/forwards?project=default");
      expect(JSON.parse(fetchMock.mock.calls[1]![1]!.body as string)).toEqual({ listen_address: "10.0.0.1", description: "fwd" });
      expect(fetchMock.mock.calls[2]![0]).toBe("/1.0/networks/net1/forwards/10.0.0.1?project=default");
    });

    it("zones list, create, and delete", async () => {
      const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse(200, [{ name: "zone1" }])));
      vi.stubGlobal("fetch", fetchMock);
      await networkExtrasApi.listZones();
      await networkExtrasApi.createZone({ name: "zone1", description: "internal" });
      await networkExtrasApi.deleteZone("zone1");
      expect(fetchMock.mock.calls[0]![0]).toBe("/1.0/network-zones?project=default&recursion=1");
      expect(fetchMock.mock.calls[1]![0]).toBe("/1.0/network-zones?project=default");
      expect(JSON.parse(fetchMock.mock.calls[1]![1]!.body as string)).toEqual({ name: "zone1", description: "internal" });
      expect(fetchMock.mock.calls[2]![0]).toBe("/1.0/network-zones/zone1?project=default");
    });

    it("address sets list, create, and delete", async () => {
      const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse(200, [{ name: "set1", addresses: [] }])));
      vi.stubGlobal("fetch", fetchMock);
      await networkExtrasApi.listAddressSets();
      await networkExtrasApi.createAddressSet({ name: "set1", addresses: ["10.0.0.0/24"] });
      await networkExtrasApi.deleteAddressSet("set1");
      expect(fetchMock.mock.calls[0]![0]).toBe("/1.0/network-address-sets?project=default&recursion=1");
      expect(fetchMock.mock.calls[1]![0]).toBe("/1.0/network-address-sets?project=default");
      expect(JSON.parse(fetchMock.mock.calls[1]![1]!.body as string)).toEqual({ name: "set1", addresses: ["10.0.0.0/24"] });
      expect(fetchMock.mock.calls[2]![0]).toBe("/1.0/network-address-sets/set1?project=default");
    });

    it("leases list hits recursion=1", async () => {
      const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse(200, [{ address: "10.0.0.5" }])));
      vi.stubGlobal("fetch", fetchMock);
      await networkExtrasApi.listLeases("net1");
      expect(fetchMock).toHaveBeenCalledWith("/1.0/networks/net1/leases?project=default&recursion=1", expect.anything());
    });
  });

  describe("volumes", () => {
    it("volume list and get URLs", async () => {
      const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse(200, [{ name: "vol1", type: "custom" }])));
      vi.stubGlobal("fetch", fetchMock);
      await volumesApi.list("default");
      await volumesApi.get("default", "custom", "vol1");
      expect(fetchMock.mock.calls[0]![0]).toBe("/1.0/storage-pools/default/volumes?project=default&recursion=1");
      expect(fetchMock.mock.calls[1]![0]).toBe("/1.0/storage-pools/default/volumes/custom/vol1?project=default");
    });

    it("volume create posts body with project", async () => {
      const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, null));
      vi.stubGlobal("fetch", fetchMock);
      await volumesApi.create("default", { name: "vol1", type: "custom", content_type: "filesystem", config: { size: "10GB" } });
      const [url, init] = fetchMock.mock.calls[0]!;
      expect(url).toBe("/1.0/storage-pools/default/volumes?project=default");
      expect(init?.method).toBe("POST");
      expect(JSON.parse(init?.body as string)).toEqual({ name: "vol1", type: "custom", content_type: "filesystem", config: { size: "10GB" } });
    });

    it("volume update, resize, rename, and delete", async () => {
      const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse(200, null)));
      vi.stubGlobal("fetch", fetchMock);
      await volumesApi.update("default", "custom", "vol1", { config: { size: "20GB" } });
      await volumesApi.rename("default", "custom", "vol1", "vol2");
      await volumesApi.delete("default", "custom", "vol1");
      expect(fetchMock.mock.calls[0]![0]).toBe("/1.0/storage-pools/default/volumes/custom/vol1?project=default");
      expect(fetchMock.mock.calls[0]![1]!.method).toBe("PUT");
      expect(JSON.parse(fetchMock.mock.calls[0]![1]!.body as string)).toEqual({ config: { size: "20GB" } });
      expect(fetchMock.mock.calls[1]![0]).toBe("/1.0/storage-pools/default/volumes/custom/vol1?project=default");
      expect(JSON.parse(fetchMock.mock.calls[1]![1]!.body as string)).toEqual({ name: "vol2" });
      expect(fetchMock.mock.calls[2]![0]).toBe("/1.0/storage-pools/default/volumes/custom/vol1?project=default");
      expect(fetchMock.mock.calls[2]![1]!.method).toBe("DELETE");
    });

    it("volume resize keeps the other settings, because PUT replaces them all", async () => {
      const current = { name: "vol1", description: "db data", config: { size: "10GB", "snapshots.expiry": "7d" } };
      const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse(200, { type: "sync", metadata: current })));
      vi.stubGlobal("fetch", fetchMock);
      await volumesApi.resize("default", "custom", "vol1", "30GB");
      expect(fetchMock.mock.calls[1]![1]!.method).toBe("PUT");
      expect(JSON.parse(fetchMock.mock.calls[1]![1]!.body as string)).toEqual({ description: "db data", config: { size: "30GB", "snapshots.expiry": "7d" } });
    });

    it("volume snapshots drop the volume prefix the daemon puts on their name", async () => {
      vi.stubGlobal("fetch", vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse(200, [{ name: "vol1/snap1" }, { name: "snap2" }]))));
      expect((await volumesApi.listSnapshots("default", "custom", "vol1")).map((s) => s.name)).toEqual(["snap1", "snap2"]);
    });

    it("volume snapshot list URL, create, and delete", async () => {
      const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse(200, [{ name: "snap1" }])));
      vi.stubGlobal("fetch", fetchMock);
      await volumesApi.listSnapshots("default", "custom", "vol1");
      await volumesApi.createSnapshot("default", "custom", "vol1", "snap1");
      await volumesApi.deleteSnapshot("default", "custom", "vol1", "snap1");
      expect(fetchMock.mock.calls[0]![0]).toBe("/1.0/storage-pools/default/volumes/custom/vol1/snapshots?project=default&recursion=1");
      expect(fetchMock.mock.calls[1]![0]).toBe("/1.0/storage-pools/default/volumes/custom/vol1/snapshots?project=default");
      expect(JSON.parse(fetchMock.mock.calls[1]![1]!.body as string)).toEqual({ name: "snap1" });
      expect(fetchMock.mock.calls[2]![0]).toBe("/1.0/storage-pools/default/volumes/custom/vol1/snapshots/snap1?project=default");
    });

    it("volume snapshot restore puts restore key on the volume", async () => {
      const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse(200, null)));
      vi.stubGlobal("fetch", fetchMock);
      await volumesApi.restoreSnapshot("default", "custom", "vol1", "snap1");
      const [url, init] = fetchMock.mock.calls[0]!;
      expect(url).toBe("/1.0/storage-pools/default/volumes/custom/vol1?project=default");
      expect(init?.method).toBe("PUT");
      expect(JSON.parse(init?.body as string)).toEqual({ restore: "snap1" });
    });

    it("iso upload posts to the volumes collection with incus type and name headers", async () => {
      const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse(200, null)));
      vi.stubGlobal("fetch", fetchMock);
      const file = new Blob(["iso-bytes"], { type: "application/octet-stream" });
      await volumesApi.uploadIso("default", "myiso", file);
      const [url, init] = fetchMock.mock.calls[0]!;
      expect(url).toBe("/1.0/storage-pools/default/volumes?project=default");
      expect(init?.method).toBe("POST");
      expect(init?.headers).toEqual({ "Content-Type": "application/octet-stream", "X-Incus-type": "iso", "X-Incus-name": "myiso" });
      expect(init?.body).toBe(file);
    });

    it("bucket list, create, and delete", async () => {
      const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse(200, [{ name: "bkt1" }])));
      vi.stubGlobal("fetch", fetchMock);
      await volumesApi.listBuckets("default");
      await volumesApi.createBucket("default", { name: "bkt1", description: "backup" });
      await volumesApi.deleteBucket("default", "bkt1");
      expect(fetchMock.mock.calls[0]![0]).toBe("/1.0/storage-pools/default/buckets?project=default&recursion=1");
      expect(fetchMock.mock.calls[1]![0]).toBe("/1.0/storage-pools/default/buckets?project=default");
      expect(JSON.parse(fetchMock.mock.calls[1]![1]!.body as string)).toEqual({ name: "bkt1", description: "backup" });
      expect(fetchMock.mock.calls[2]![0]).toBe("/1.0/storage-pools/default/buckets/bkt1?project=default");
    });
  });

  describe("instance extras", () => {
    it("copy posts source type copy to the instances collection", async () => {
      const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, null));
      vi.stubGlobal("fetch", fetchMock);
      await instancesApi.copy("web1", "web2", { live: true, pool: "default" });
      const [url, init] = fetchMock.mock.calls[0]!;
      expect(url).toBe("/1.0/instances?project=default");
      expect(init?.method).toBe("POST");
      expect(JSON.parse(init?.body as string)).toEqual({ source: { type: "copy", source: "web1" }, name: "web2", live: true, pool: "default" });
    });

    it("copy places a source project inside the source object", async () => {
      const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, null));
      vi.stubGlobal("fetch", fetchMock);
      await instancesApi.copy("web1", "web2", { sourceProject: "other", targetProject: "other" });
      expect(JSON.parse(fetchMock.mock.calls[0]![1]!.body as string)).toEqual({ source: { type: "copy", source: "web1", project: "other" }, name: "web2" });
      expect(fetchMock.mock.calls[0]![0]).toBe("/1.0/instances?project=other");
    });

    it("rename posts the new name", async () => {
      const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, null));
      vi.stubGlobal("fetch", fetchMock);
      await instancesApi.rename("web1", "web2");
      const [url, init] = fetchMock.mock.calls[0]!;
      expect(url).toBe("/1.0/instances/web1?project=default");
      expect(JSON.parse(init?.body as string)).toEqual({ name: "web2" });
    });

    it("move puts target in the query and migration flag in the body", async () => {
      const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, null));
      vi.stubGlobal("fetch", fetchMock);
      await instancesApi.move("web1", { target: "incus-2", live: true });
      const [url, init] = fetchMock.mock.calls[0]!;
      expect(url).toBe("/1.0/instances/web1?project=default&target=incus-2");
      expect(JSON.parse(init?.body as string)).toEqual({ migration: true, live: true });
    });

    it("move keeps the destination project in the body and the source project in the query", async () => {
      const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, null));
      vi.stubGlobal("fetch", fetchMock);
      await instancesApi.move("web1", { project: "prod", target: "incus-2" }, "dev");
      const [url, init] = fetchMock.mock.calls[0]!;
      expect(url).toBe("/1.0/instances/web1?project=dev&target=incus-2");
      expect(JSON.parse(init?.body as string)).toEqual({ migration: true, project: "prod" });
    });

    it("rebuild posts image source to rebuild URL", async () => {
      const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, null));
      vi.stubGlobal("fetch", fetchMock);
      await instancesApi.rebuild("web1", { source: { type: "image", alias: "ubuntu/24.04" } });
      const [url, init] = fetchMock.mock.calls[0]!;
      expect(url).toBe("/1.0/instances/web1/rebuild?project=default");
      expect(JSON.parse(init?.body as string)).toEqual({ source: { type: "image", alias: "ubuntu/24.04" } });
    });

    it("freeze and unfreeze wrap setState", async () => {
      const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse(200, null)));
      vi.stubGlobal("fetch", fetchMock);
      await instancesApi.freeze("web1");
      await instancesApi.unfreeze("web1");
      expect(JSON.parse(fetchMock.mock.calls[0]![1]!.body as string)).toEqual({ action: "freeze", force: false });
      expect(JSON.parse(fetchMock.mock.calls[1]![1]!.body as string)).toEqual({ action: "unfreeze", force: false });
    });

    it("backups list, create, and delete", async () => {
      const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse(200, [{ name: "b1" }])));
      vi.stubGlobal("fetch", fetchMock);
      await instancesApi.listBackups("web1");
      await instancesApi.createBackup("web1", "b1");
      await instancesApi.deleteBackup("web1", "b1");
      expect(fetchMock.mock.calls[0]![0]).toBe("/1.0/instances/web1/backups?project=default&recursion=1");
      expect(fetchMock.mock.calls[1]![0]).toBe("/1.0/instances/web1/backups?project=default");
      expect(JSON.parse(fetchMock.mock.calls[1]![1]!.body as string)).toEqual({ name: "b1" });
      expect(fetchMock.mock.calls[2]![0]).toBe("/1.0/instances/web1/backups/b1?project=default");
    });
  });

  describe("infra extras", () => {
    it("project update is PUT with body and not project-scoped", async () => {
      const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, null));
      vi.stubGlobal("fetch", fetchMock);
      await infraApi.updateProject("default", { description: "prod", config: { "features.images": "true" } });
      const [url, init] = fetchMock.mock.calls[0]!;
      expect(url).toBe("/1.0/projects/default");
      expect(init?.method).toBe("PUT");
      expect(JSON.parse(init?.body as string)).toEqual({ description: "prod", config: { "features.images": "true" } });
    });

    it("network config update is PUT", async () => {
      const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, null));
      vi.stubGlobal("fetch", fetchMock);
      await infraApi.updateNetworkConfig("net1", { config: { "ipv4.address": "10.0.0.1/24" } });
      const [url, init] = fetchMock.mock.calls[0]!;
      expect(url).toBe("/1.0/networks/net1?project=default");
      expect(init?.method).toBe("PUT");
      expect(JSON.parse(init?.body as string)).toEqual({ config: { "ipv4.address": "10.0.0.1/24" } });
    });

    it("network get hits the network URL", async () => {
      const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, { name: "net1", config: {} }));
      vi.stubGlobal("fetch", fetchMock);
      await infraApi.getNetwork("net1");
      expect(fetchMock).toHaveBeenCalledWith("/1.0/networks/net1?project=default", expect.anything());
    });

    it("pool config update is PUT", async () => {
      const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, null));
      vi.stubGlobal("fetch", fetchMock);
      await infraApi.updatePoolConfig("default", { config: { "volume.size": "30GB" } });
      const [url, init] = fetchMock.mock.calls[0]!;
      expect(url).toBe("/1.0/storage-pools/default?project=default");
      expect(init?.method).toBe("PUT");
      expect(JSON.parse(init?.body as string)).toEqual({ config: { "volume.size": "30GB" } });
    });
  });

  describe("cluster extras", () => {
    it("groups list, create, and delete are not project-scoped", async () => {
      const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse(200, [{ name: "g1", members: [] }])));
      vi.stubGlobal("fetch", fetchMock);
      await clusterApi.listGroups();
      await clusterApi.createGroup({ name: "g1", description: "web" });
      await clusterApi.deleteGroup("g1");
      expect(fetchMock.mock.calls[0]![0]).toBe("/1.0/cluster/groups?recursion=1");
      expect(fetchMock.mock.calls[1]![0]).toBe("/1.0/cluster/groups");
      expect(JSON.parse(fetchMock.mock.calls[1]![1]!.body as string)).toEqual({ name: "g1", description: "web" });
      expect(fetchMock.mock.calls[2]![0]).toBe("/1.0/cluster/groups/g1");
    });

    it("group update is PATCH with description", async () => {
      const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, null));
      vi.stubGlobal("fetch", fetchMock);
      await clusterApi.updateGroup("g1", { description: "web" });
      const [url, init] = fetchMock.mock.calls[0]!;
      expect(url).toBe("/1.0/cluster/groups/g1");
      expect(init?.method).toBe("PATCH");
      expect(JSON.parse(init?.body as string)).toEqual({ description: "web" });
    });

    it("setMemberState posts the action", async () => {
      const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, null));
      vi.stubGlobal("fetch", fetchMock);
      await clusterApi.setMemberState("incus-1", "evacuate");
      const [url, init] = fetchMock.mock.calls[0]!;
      expect(url).toBe("/1.0/cluster/members/incus-1/state");
      expect(init?.method).toBe("POST");
      expect(JSON.parse(init?.body as string)).toEqual({ action: "evacuate" });
    });

    it("join token posts server_name and groups", async () => {
      const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, { type: "sync", metadata: { token: "t" } }));
      vi.stubGlobal("fetch", fetchMock);
      await clusterApi.createJoinToken("new-node", ["g1"]);
      const [url, init] = fetchMock.mock.calls[0]!;
      expect(url).toBe("/1.0/cluster/members");
      expect(JSON.parse(init?.body as string)).toEqual({ server_name: "new-node", groups: ["g1"] });
    });

    it("join token defaults to empty groups", async () => {
      const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, { type: "sync", metadata: { token: "t" } }));
      vi.stubGlobal("fetch", fetchMock);
      await clusterApi.createJoinToken("new-node");
      expect(JSON.parse(fetchMock.mock.calls[0]![1]!.body as string)).toEqual({ server_name: "new-node", groups: [] });
    });
  });

  it("operations list flattens the groups by status", async () => {
    const groups = { running: [{ id: "a" }], failure: [{ id: "b" }, { id: "c" }] };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse(200, { type: "sync", metadata: groups })));
    expect((await operationsApi.list()).map((o) => o.id)).toEqual(["a", "b", "c"]);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse(200, { type: "sync", metadata: {} })));
    expect(await operationsApi.list()).toEqual([]);
  });

  it("subscribes to events of every project", () => {
    expect(eventsUrl()).toContain("all-projects=true");
  });
});
