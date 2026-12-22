import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Tree } from "./tree";
import { EmptyState } from "./empty-state";
import { SplitPane } from "./split-pane";

describe("Tree", () => {
  const nodes = [
    {
      id: "project-default",
      label: "default",
      children: [
        { id: "instances", label: "Instances", badge: <span>3</span> },
        { id: "images", label: "Images" },
      ],
    },
  ];

  it("clicking a row opens closed parents but never collapses", async () => {
    const user = userEvent.setup();
    render(<Tree nodes={nodes} />);
    expect(screen.getByTestId("tree-instances")).toBeInTheDocument();
    expect(screen.getAllByRole("group").length).toBeGreaterThan(0);
    // Clicking an open row keeps the subtree open...
    await user.click(screen.getByTestId("tree-project-default"));
    expect(screen.getAllByRole("group").length).toBeGreaterThan(0);
    // The toggle button collapses...
    await user.click(screen.getByTestId("tree-toggle-project-default"));
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
    // ...and clicking the row opens it again (one-way).
    await user.click(screen.getByTestId("tree-project-default"));
    expect(screen.getAllByRole("group").length).toBeGreaterThan(0);
  });

  it("calls onSelect", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(<Tree nodes={nodes} onSelect={onSelect} />);
    await user.click(screen.getByTestId("tree-instances"));
    expect(onSelect).toHaveBeenCalledWith("instances");
  });

  it("collapses everything, including roots, with initialExpanded=false", () => {
    render(<Tree nodes={nodes} initialExpanded={false} />);
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
    expect(screen.queryByTestId("tree-instances")).not.toBeInTheDocument();
  });

  it("fires a node's onContextMenu on right-click", () => {
    const onContextMenu = vi.fn();
    render(<Tree nodes={[{ id: "n", label: "node", onContextMenu }]} />);
    fireEvent.contextMenu(screen.getByTestId("tree-n"));
    expect(onContextMenu).toHaveBeenCalledTimes(1);
  });

  it("renders a hover action and stops propagation", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const onAction = vi.fn();
    render(<Tree nodes={[{ id: "n", label: "node", action: <button data-testid="node-action" onClick={onAction}>+</button> }]} onSelect={onSelect} />);
    expect(screen.getByTestId("node-action")).toBeInTheDocument();
    await user.click(screen.getByTestId("node-action"));
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(onSelect).not.toHaveBeenCalled();
  });
});

describe("EmptyState", () => {
  it("renders title and action", () => {
    render(<EmptyState title="No instances" action={<button>Create</button>} />);
    expect(screen.getByTestId("empty-state")).toHaveTextContent("No instances");
    expect(screen.getByRole("button", { name: "Create" })).toBeInTheDocument();
  });
});

describe("SplitPane", () => {
  it("renders both panes", () => {
    render(<SplitPane left={<div>left</div>} right={<div>right</div>} />);
    expect(screen.getByText("left")).toBeInTheDocument();
    expect(screen.getByText("right")).toBeInTheDocument();
    expect(screen.getByTestId("split-handle")).toBeInTheDocument();
  });
});

describe("Tree keyboard navigation", () => {
  const nodes = [
    { id: "a", label: "A", children: [{ id: "a1", label: "A1" }] },
    { id: "b", label: "B" },
  ];
  const rows = () => document.querySelectorAll<HTMLElement>("[data-tree-row]");

  it("moves with arrows and selects with Enter", async () => {
    const onSelect = vi.fn();
    render(<Tree nodes={nodes} onSelect={onSelect} />);
    rows()[0]!.focus();
    await userEvent.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(rows()[1]);
    await userEvent.keyboard("{Enter}");
    expect(onSelect).toHaveBeenCalledWith("a1");
  });

  it("collapses and expands with left/right", async () => {
    render(<Tree nodes={nodes} />);
    rows()[0]!.focus();
    await userEvent.keyboard("{ArrowLeft}");
    expect(rows()).toHaveLength(2);
    await userEvent.keyboard("{ArrowRight}");
    expect(rows()).toHaveLength(3);
    await userEvent.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(rows()[1]);
    await userEvent.keyboard("{ArrowLeft}");
    expect(document.activeElement).toBe(rows()[0]);
  });
});

describe("Tree focus and links", () => {
  const onLink = vi.fn((e: { preventDefault: () => void }) => e.preventDefault());
  const nodes = [
    { id: "a", label: "A", children: [{ id: "a1", label: <a href="/a1?project=dev" tabIndex={-1} onClick={onLink}>A1</a> }] },
    { id: "b", label: "B" },
  ];
  const stops = () => [...document.querySelectorAll<HTMLElement>("[data-tree-row]")].filter((r) => r.tabIndex === 0).map((r) => r.textContent);
  beforeEach(() => { onLink.mockClear(); });

  it("is a single Tab stop that follows focus", async () => {
    render(<><Tree nodes={nodes} selectedId="b" /><button>after</button></>);
    expect(stops()).toEqual(["B"]);
    await userEvent.tab();
    await userEvent.keyboard("{Home}");
    expect(stops()).toEqual(["A"]);
    await userEvent.tab();
    expect(screen.getByText("after")).toHaveFocus();
  });

  it("keeps a Tab stop when the focused row is collapsed away", async () => {
    render(<Tree nodes={nodes} selectedId="a1" />);
    expect(stops()).toEqual(["A1"]);
    await userEvent.click(screen.getByTestId("tree-toggle-a"));
    expect(stops()).toEqual(["A"]);
  });

  it("follows the row's own link once, whether clicked or activated by keyboard", async () => {
    const onSelect = vi.fn();
    render(<Tree nodes={nodes} onSelect={onSelect} />);
    await userEvent.click(screen.getByText("A1"));
    expect(onLink).toHaveBeenCalledTimes(1);
    screen.getByText("A1").closest<HTMLElement>("[data-tree-row]")!.focus();
    await userEvent.keyboard("{Enter}");
    expect(onLink).toHaveBeenCalledTimes(2);
    expect(onSelect).not.toHaveBeenCalled();
  });
});
