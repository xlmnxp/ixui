import { deleteEach } from "./bulk-delete";
import { toast } from "../components/toast";

vi.mock("../api", () => ({ operationsApi: { wait: vi.fn() } }));
vi.mock("../components/toast", () => ({ toast: vi.fn() }));

it("reports only what was deleted and returns what is left", async () => {
  const { operationsApi } = await import("../api");
  vi.mocked(operationsApi.wait).mockResolvedValue({ status: "Failure", err: "in use" } as never);
  const left = await deleteEach("image", ["a", "b", "c"], (key) =>
    key === "a" ? Promise.resolve(undefined) : key === "b" ? Promise.resolve({ type: "async", operation: "op" } as never) : Promise.reject(new Error("denied")));
  expect(left).toEqual(["b", "c"]);
  expect(toast).toHaveBeenCalledWith("success", "Deleted 1 image");
  expect(toast).toHaveBeenCalledWith("danger", "Could not delete 2 of 3 images — b: in use; c: denied");
});
