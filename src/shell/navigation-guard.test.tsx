import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Link, MemoryRouter, Route, Routes, useNavigate } from "react-router-dom";
import { NavigationGuard } from "./navigation-guard";
import { SKIP_UNSAVED_GUARD, unsavedStore } from "../state/unsaved";

function Editor() {
  const navigate = useNavigate();
  return (
    <>
      <p>editor</p>
      <Link to="/other">leave</Link>
      <Link to="/">same page</Link>
      <button onClick={() => navigate("/other", { state: SKIP_UNSAVED_GUARD })}>forced</button>
    </>
  );
}

function renderGuard() {
  render(
    <MemoryRouter>
      <NavigationGuard>
        <Routes>
          <Route path="/" element={<Editor />} />
          <Route path="/other" element={<p>other</p>} />
        </Routes>
      </NavigationGuard>
    </MemoryRouter>
  );
}

describe("NavigationGuard", () => {
  beforeEach(() => unsavedStore.setState(false));
  afterEach(() => unsavedStore.setState(false));

  it("navigates freely with nothing unsaved", async () => {
    renderGuard();
    await userEvent.click(screen.getByText("leave"));
    expect(screen.getByText("other")).toBeInTheDocument();
  });

  it("stays on the page when the user keeps editing", async () => {
    unsavedStore.setState(true);
    renderGuard();
    await userEvent.click(screen.getByText("leave"));
    expect(screen.getByText("editor")).toBeInTheDocument();
    await userEvent.click(screen.getByTestId("confirm-cancel"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByText("editor")).toBeInTheDocument();
  });

  it("continues to the requested page after discarding", async () => {
    unsavedStore.setState(true);
    renderGuard();
    await userEvent.click(screen.getByText("leave"));
    await userEvent.click(screen.getByTestId("confirm-confirm"));
    expect(screen.getByText("other")).toBeInTheDocument();
  });

  it("does not ask when the target is the current page", async () => {
    unsavedStore.setState(true);
    renderGuard();
    await userEvent.click(screen.getByText("same page"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("lets a completed delete or rename leave without asking", async () => {
    unsavedStore.setState(true);
    renderGuard();
    await userEvent.click(screen.getByText("forced"));
    expect(screen.getByText("other")).toBeInTheDocument();
  });

  it("asks the browser to confirm closing the page only while dirty", () => {
    renderGuard();
    const clean = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(clean);
    expect(clean.defaultPrevented).toBe(false);
    unsavedStore.setState(true);
    const dirty = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(dirty);
    expect(dirty.defaultPrevented).toBe(true);
  });
});
