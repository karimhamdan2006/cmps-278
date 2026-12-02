async function responseError(response) {
  const data = await response.json().catch(() => null);
  return new Error(data?.error?.message || `Request failed (${response.status}).`);
}

export async function loadSession() {
  const response = await fetch("/api/session", { cache: "no-store" });
  if (!response.ok) throw await responseError(response);
  const { user } = await response.json();
  return { user, token: response.headers.get("X-CSRF-Token") };
}

export async function writeJson(url, method, body) {
  const { token } = await loadSession();
  if (!token) throw new Error("Could not obtain a session token.");
  const response = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json", "X-CSRF-Token": token },
    body: JSON.stringify(body)
  });
  if (!response.ok) throw await responseError(response);
}

export function bindAction(button, status, action) {
  return async (event) => {
    event.preventDefault();
    if (button.disabled) return;
    button.disabled = true;
    status.textContent = "";
    try {
      await action();
    } catch (error) {
      status.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  };
}
