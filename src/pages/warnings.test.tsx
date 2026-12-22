import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { WarningsPage } from "./warnings";
import { ApiError } from "../api/client";

vi.mock("../api", () => {
  const warning = { project: "", location: "node-1", count: 1, first_seen_at: "2026-08-12T08:00:00Z", last_seen_at: "2026-08-12T08:30:00Z" };
  return {
    warningsApi: {
      list: vi.fn().mockResolvedValue([
        { ...warning, uuid: "w2", type: "Instance type not operational", last_message: "KVM missing", status: "acknowledged", severity: "low", entity_url: "" },
        { ...warning, uuid: "w1", type: "Offline cluster member", last_message: "No heartbeat", status: "new", severity: "high", count: 12, entity_url: "/1.0/cluster/members/node-3" },
        { ...warning, uuid: "w3", type: "Instance autostart failure", last_message: "", status: "resolved", severity: "moderate", entity_url: "/1.0/instances/web1?project=prod" },
      ]),
      ack: vi.fn().mockResolvedValue(undefined),
    },
  };
});

const renderPage = () => render(<MemoryRouter><WarningsPage /></MemoryRouter>);

describe("WarningsPage", () => {
  it("shows what Incus reports, with links to the affected resource", async () => {
    renderPage();
    expect(await screen.findByText("No heartbeat")).toBeInTheDocument();
    expect(screen.getByText("Offline cluster member")).toBeInTheDocument();
    expect(screen.getByText("12")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "node-3" })).toHaveAttribute("href", "/members/node-3");
    expect(screen.getByRole("link", { name: "web1" })).toHaveAttribute("href", "/instances/web1?project=prod");
    expect(screen.queryByText(/undefined/)).not.toBeInTheDocument();
  });

  it("lists new warnings first and only offers to acknowledge those", async () => {
    renderPage();
    await screen.findByText("No heartbeat");
    expect(screen.getAllByRole("row")[1]).toHaveTextContent("Offline cluster member");
    expect(screen.getByTestId("warning-ack-w1")).toBeInTheDocument();
    expect(screen.queryByTestId("warning-ack-w2")).not.toBeInTheDocument();
    expect(screen.queryByTestId("warning-ack-w3")).not.toBeInTheDocument();
  });

  it("acks a warning and refreshes the list", async () => {
    const { warningsApi } = await import("../api");
    vi.mocked(warningsApi.list).mockClear();
    renderPage();
    await userEvent.click(await screen.findByTestId("warning-ack-w1"));
    await waitFor(() => expect(warningsApi.ack).toHaveBeenCalledWith("w1"));
    await waitFor(() => expect(warningsApi.list).toHaveBeenCalledTimes(2));
  });

  it("shows permission denied instead of crashing on 403", async () => {
    const { warningsApi } = await import("../api");
    vi.mocked(warningsApi.list).mockRejectedValueOnce(new ApiError(403, 403, "denied"));
    renderPage();
    expect(await screen.findByTestId("permission-denied")).toBeInTheDocument();
  });

  it("does not claim there are no warnings when loading fails, and can retry", async () => {
    const { warningsApi } = await import("../api");
    vi.mocked(warningsApi.list).mockRejectedValueOnce(new Error("daemon unreachable"));
    renderPage();
    expect(await screen.findByText("daemon unreachable")).toBeInTheDocument();
    expect(screen.queryByText("No warnings")).not.toBeInTheDocument();
    await userEvent.click(screen.getByTestId("load-retry"));
    expect(await screen.findByText("No heartbeat")).toBeInTheDocument();
  });
});
