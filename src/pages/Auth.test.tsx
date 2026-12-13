import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Auth from "./Auth";

type Handler = (url: string, init?: RequestInit) => Response | Promise<Response>;
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

let handler: Handler;
const fetchMock = vi.fn((url: string, init?: RequestInit) => handler(url, init));

function renderAuth(path = "/auth") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/auth" element={<Auth />} />
          <Route path="/dashboard" element={<p>dashboard page</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  handler = () => json(200, { user: null, providers: { google: true } });
});
afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockClear();
});

describe("Auth page", () => {
  it("offers Google sign-in when the server has it configured", async () => {
    renderAuth();
    expect(await screen.findByRole("button", { name: /continue with google/i })).toBeInTheDocument();
  });

  it("hides Google sign-in when it is not configured", async () => {
    handler = () => json(200, { user: null, providers: { google: false } });
    renderAuth();
    await screen.findByRole("heading", { name: /welcome back/i });
    expect(screen.queryByRole("button", { name: /continue with google/i })).not.toBeInTheDocument();
  });

  it("signs in and sends the user to the dashboard", async () => {
    handler = (url) =>
      url.endsWith("/auth/login")
        ? json(200, { user: { id: "u1", email: "a@b.co", fullName: "A", avatarUrl: null, hasPassword: true, providers: [] } })
        : json(200, { user: null, providers: { google: false } });
    renderAuth();
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText(/email/i), "a@b.co");
    await user.type(screen.getByLabelText(/^password$/i), "hunter22hunter");
    await user.click(screen.getByRole("button", { name: /^sign in$/i }));

    expect(await screen.findByText("dashboard page")).toBeInTheDocument();
    const [, init] = fetchMock.mock.calls.find(([u]) => u.endsWith("/auth/login"))!;
    expect(JSON.parse(String(init?.body))).toEqual({ email: "a@b.co", password: "hunter22hunter" });
    expect(new Headers(init?.headers).get("X-Timezone")).toBeTruthy();
  });

  it("shows the server's error inline when sign-in fails", async () => {
    handler = (url) =>
      url.endsWith("/auth/login")
        ? json(401, { error: "Invalid email or password" })
        : json(200, { user: null, providers: { google: false } });
    renderAuth();
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText(/email/i), "a@b.co");
    await user.type(screen.getByLabelText(/^password$/i), "wrong-password");
    await user.click(screen.getByRole("button", { name: /^sign in$/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid email or password");
  });

  it("explains errors coming back from the Google redirect", async () => {
    renderAuth("/auth?error=account_exists");
    expect(await screen.findByRole("alert")).toHaveTextContent(/connect Google from Settings/i);
  });

  it("asks for a name when creating an account", async () => {
    renderAuth();
    const user = userEvent.setup();
    await user.click(await screen.findByRole("tab", { name: /create account/i }));
    await waitFor(() => expect(screen.getByLabelText(/full name/i)).toBeInTheDocument());
  });
});
