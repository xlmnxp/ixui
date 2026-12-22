import { waitForResult } from "./operation-result";
import { operationsApi } from "../api";

vi.mock("../api", () => ({ operationsApi: { wait: vi.fn() } }));

const accepted = { type: "async", status: "Operation created", status_code: 100, operation: "/1.0/operations/op1", metadata: null } as const;

describe("waitForResult", () => {
  beforeEach(() => vi.clearAllMocks());

  it("returns at once when the response is not a background operation", async () => {
    await waitForResult(null, "Failed");
    expect(operationsApi.wait).not.toHaveBeenCalled();
  });

  it("resolves when the operation succeeds", async () => {
    vi.mocked(operationsApi.wait).mockResolvedValue({ status: "Success", status_code: 200 } as never);
    await expect(waitForResult(accepted, "Failed")).resolves.toBeUndefined();
    expect(operationsApi.wait).toHaveBeenCalledWith("/1.0/operations/op1");
  });

  it("throws the daemon's error when the operation fails", async () => {
    vi.mocked(operationsApi.wait).mockResolvedValue({ status: "Failure", status_code: 400, err: "disk full" } as never);
    await expect(waitForResult(accepted, "Failed")).rejects.toThrow("disk full");
  });

  it("falls back when the failure has no message", async () => {
    vi.mocked(operationsApi.wait).mockResolvedValue({ status: "Cancelled", status_code: 401, err: "" } as never);
    await expect(waitForResult(accepted, "Restore failed")).rejects.toThrow("Restore failed");
  });

  it("does not report success while the operation is still running", async () => {
    vi.mocked(operationsApi.wait).mockResolvedValue({ status: "Running", status_code: 103 } as never);
    await expect(waitForResult(accepted, "Failed")).rejects.toThrow(/still running/);
  });
});
