import { bindAction, loadSession, writeJson } from "./session-client.js";

const form = document.querySelector("#account-form");
const status = document.querySelector("#account-status");
const signOut = document.querySelector("#sign-out");

form.addEventListener("submit", bindAction(form.querySelector("button"), status, async () => {
  const action = form.dataset.action;
  await writeJson(`/api/auth/${action}`, "POST", Object.fromEntries(new FormData(form)));
  window.location.assign(action === "register" ? "/signin" : "/#directory");
}));

signOut.addEventListener("click", bindAction(signOut, status, async () => {
  await writeJson("/api/auth/logout", "POST", {});
  window.location.assign("/signin");
}));

loadSession().then(({ user }) => {
  if (user) {
    form.hidden = true;
    signOut.hidden = false;
    status.textContent = `Signed in as ${user.name}.`;
  }
}).catch((error) => {
  status.textContent = error.message;
});
