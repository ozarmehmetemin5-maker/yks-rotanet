import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useConfirmation } from "@/components/confirmation";
import { CardSolutions } from "@/components/card-solutions";

const fetchSolutions = vi.hoisted(() => vi.fn());
vi.mock("@/lib/data", () => ({ fetchSolutions }));
vi.mock("@/components/math-text", () => ({ MathText: ({ text }: { text: string }) => <p>{text}</p> }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

function ConfirmHarness({ action }: { action: () => unknown | Promise<unknown> }) {
  const confirmation = useConfirmation();
  return <>{confirmation.dialog}<button onClick={() => confirmation.ask({ title: "Soru silinsin mi?", description: "Soru kalıcı olarak silinecek.", confirmLabel: "Evet, sil", danger: true, onConfirm: action })}>Sil</button></>;
}

describe("critical confirmation", () => {
  it("initial click and cancel never execute the critical action", () => {
    const action = vi.fn();
    render(<ConfirmHarness action={action} />);
    fireEvent.click(screen.getByRole("button", { name: "Sil" }));
    expect(action).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Vazgeç" }));
    expect(action).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
  it("executes only after explicit approval and prevents double submission", async () => {
    let finish: (() => void) | undefined;
    const action = vi.fn(() => new Promise<void>((resolve) => { finish = resolve; }));
    render(<ConfirmHarness action={action} />);
    fireEvent.click(screen.getByRole("button", { name: "Sil" }));
    fireEvent.click(screen.getByRole("button", { name: "Evet, sil" }));
    expect(action).toHaveBeenCalledTimes(1);
    const busy = screen.getByRole("button", { name: "İşleniyor…" });
    expect(busy).toBeDisabled();
    fireEvent.click(busy);
    expect(action).toHaveBeenCalledTimes(1);
    finish?.();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
});

describe("solution visibility", () => {
  it("hides and does not fetch solutions until the button is pressed, then hides them again", async () => {
    fetchSolutions.mockResolvedValue([{ id: "solution", steps: [{ id: "step", content: "Gizli çözüm adımı", imageUrl: null }] }]);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><CardSolutions questionId="question" /></QueryClientProvider>);
    expect(screen.queryByText("Gizli çözüm adımı")).not.toBeInTheDocument();
    expect(fetchSolutions).not.toHaveBeenCalled();
    const show = screen.getByRole("button", { name: "Çözümü göster" });
    expect(show).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(show);
    expect(await screen.findByText("Gizli çözüm adımı")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Çözümü gizle" }));
    expect(screen.queryByText("Gizli çözüm adımı")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Çözümü göster" })).toHaveAttribute("aria-expanded", "false");
    client.clear();
  });
});