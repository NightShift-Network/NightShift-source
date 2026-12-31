// The static edition's "Connect a Wisp server" window and Settings section.
// Does nothing in the normal version.
(() => {
  const wisp = window.NightShiftWisp;
  if (!wisp.isStatic) return;

  const HELP_URL = "https://github.com/NightShift-Network/ez2wisp";
  const RECHECK_MS = 30_000;
  const dialog = document.createElement("dialog");
  dialog.className = "wisp-dialog";
  dialog.setAttribute("aria-labelledby", "wisp-title");
  dialog.innerHTML = `
    <form method="dialog">
      <h2 id="wisp-title"></h2>
      <p id="wisp-text"></p>
      <div id="wisp-host" class="wisp-host" hidden></div>
      <div id="wisp-field">
        <label class="settings-label" for="wisp-input">Wisp address</label>
        <input id="wisp-input" class="settings-input" type="text" placeholder="wss://example.com/your-key/" autocomplete="off" autocapitalize="none" spellcheck="false">
        <p class="settings-help">Need one? <a href="${HELP_URL}" target="_blank" rel="noopener noreferrer">Run your own with ez2wisp</a></p>
      </div>
      <p id="wisp-error" class="wisp-error" role="alert"></p>
      <div class="settings-actions">
        <button id="wisp-cancel" class="settings-cancel" type="button">Not now</button>
        <button id="wisp-change" class="settings-cancel" type="button" hidden>Change server</button>
        <button id="wisp-submit" class="settings-save" type="submit">Test and connect</button>
      </div>
    </form>`;
  document.body.append(dialog);
  const part = name => dialog.querySelector(`#wisp-${name}`);
  let mode = "enter";
  let checkedAt = 0;
  let checking = false;

  function open(nextMode = "enter") {
    mode = nextMode;
    const entering = mode === "enter";
    const lost = mode === "lost";
    part("title").textContent = entering ? "Connect a Wisp server" : lost ? "Can't reach your Wisp server" : "Use this Wisp server?";
    part("text").textContent = entering
      ? "NightShift needs a Wisp server to open websites. Paste its address to get started."
      : lost
        ? "It may be turned off, or its address may have changed."
        : "Your browsing will go through it. Only connect to servers you trust.";
    part("host").hidden = entering;
    if (!entering) part("host").textContent = new URL(lost ? wisp.current() : wisp.pending).host;
    part("field").hidden = !entering;
    part("change").hidden = !lost;
    part("cancel").textContent = mode === "link" ? "Cancel" : "Not now";
    part("submit").textContent = entering ? "Test and connect" : lost ? "Try again" : "Connect";
    part("error").textContent = "";
    if (!dialog.open) dialog.showModal();
    (entering ? part("input") : part("submit")).focus();
  }

  part("cancel").addEventListener("click", () => dialog.close());
  part("change").addEventListener("click", () => open("enter"));
  dialog.addEventListener("submit", async event => {
    event.preventDefault();
    const submit = part("submit");
    const label = submit.textContent;
    part("error").textContent = "";
    submit.disabled = true;
    submit.textContent = "Testing…";
    try {
      const url = mode === "enter" ? wisp.normalize(part("input").value) : mode === "lost" ? wisp.current() : wisp.pending;
      await wisp.test(url);
      checkedAt = Date.now();
      if (!dialog.open) return; // cancelled while testing
      if (mode === "lost") {
        dialog.close();
        document.querySelector("#reload").click(); // open the waiting page again
        return;
      }
      const replaced = wisp.current();
      wisp.save(url);
      dialog.close();
      // An open connection keeps its old server until the page reloads.
      if (replaced && replaced !== wisp.current()) location.reload();
    } catch (error) {
      part("error").textContent = error.message;
    } finally {
      submit.disabled = false;
      if (submit.textContent === "Testing…") submit.textContent = label;
      updateSettings();
    }
  });

  // Called whenever a website is opened. Returns false if there is no server.
  function beforeOpening() {
    if (!wisp.current()) {
      open("enter");
      return false;
    }
    if (!checking && Date.now() - checkedAt > RECHECK_MS) {
      checking = true;
      wisp.test(wisp.current())
        .then(() => { checkedAt = Date.now(); }, () => { if (!dialog.open) open("lost"); })
        .finally(() => { checking = false; });
    }
    return true;
  }

  const useDefault = document.querySelector("#wisp-default");
  function updateSettings() {
    document.querySelector("#wisp-current").textContent = `Current server: ${wisp.redacted(wisp.current())}`;
    useDefault.hidden = !wisp.preset || wisp.current() === wisp.preset;
  }
  document.querySelector("#wisp-section").hidden = false;
  document.querySelector("#wisp-open").addEventListener("click", () => open("enter"));
  useDefault.addEventListener("click", () => {
    wisp.reset();
    location.reload();
  });
  updateSettings();

  window.NightShiftConnect = { beforeOpening };
  if (wisp.pending && wisp.pending !== wisp.current()) open("link");
  else if (!wisp.current()) open("enter");
})();
