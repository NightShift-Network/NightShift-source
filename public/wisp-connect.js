// The static edition's "Connect a Wisp server" window and Settings section.
// Does nothing in the normal version.
(() => {
  const wisp = window.NightShiftWisp;
  if (!wisp.isStatic) return;

  const HELP_URL = "https://nightshift-network.github.io/connect/";
  const RECHECK_MS = 30_000;
  const WAKE_MS = 90_000;
  const WAKE_NOTE = "Free servers on Render sleep when nobody is using them. Waking up takes about a minute.";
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
        <p class="settings-help">Need one? <a href="${HELP_URL}" target="_blank" rel="noopener noreferrer">Set one up, step by step</a></p>
      </div>
      <p id="wisp-note" class="settings-help" role="status"></p>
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
  let attempt = 0; // opening or closing the window ends the older attempt

  const canSleep = url => new URL(url).hostname.endsWith(".onrender.com");

  // Tests a server, giving one that may be asleep time to wake up.
  async function reach(url, mine) {
    const giveUpAt = Date.now() + (canSleep(url) ? WAKE_MS : 0);
    while (true) {
      try {
        return await wisp.test(url);
      } catch (error) {
        if (mine !== attempt || Date.now() >= giveUpAt) throw error;
      }
      await new Promise(resolve => setTimeout(resolve, 3000));
      if (mine !== attempt) throw new Error("Cancelled.");
    }
  }

  function openWaitingPage() {
    checkedAt = Date.now();
    dialog.close();
    document.querySelector("#reload").click();
  }

  async function waitForWake() {
    open("waking");
    const mine = attempt;
    try {
      await reach(wisp.current(), mine);
      if (mine === attempt) openWaitingPage();
    } catch {
      if (mine === attempt) open("lost");
    }
  }

  function open(nextMode = "enter") {
    attempt++;
    mode = nextMode;
    const waking = mode === "waking";
    const entering = mode === "enter";
    const lost = mode === "lost";
    part("title").textContent = entering ? "Connect a Wisp server" : waking ? "Waking up your Wisp server…" : lost ? "Can't reach your Wisp server" : "Use this Wisp server?";
    part("text").textContent = entering
      ? "NightShift needs a Wisp server to open websites. Paste its address to get started."
      : waking
        ? `${WAKE_NOTE} Your page will open by itself.`
      : lost
        ? "It may be turned off, or its address may have changed."
        : "Your browsing will go through it. Only connect to servers you trust.";
    part("host").hidden = entering;
    if (!entering) part("host").textContent = new URL(lost || waking ? wisp.current() : wisp.pending).host;
    part("field").hidden = !entering;
    part("change").hidden = !lost && !waking;
    part("submit").hidden = waking;
    part("submit").disabled = false;
    part("cancel").textContent = mode === "link" ? "Cancel" : "Not now";
    part("submit").textContent = entering ? "Test and connect" : lost ? "Try again" : "Connect";
    part("note").textContent = part("error").textContent = "";
    if (!dialog.open) dialog.showModal();
    part(entering ? "input" : waking ? "cancel" : "submit").focus();
  }

  dialog.addEventListener("close", () => { attempt++; });
  part("cancel").addEventListener("click", () => dialog.close());
  part("change").addEventListener("click", () => open("enter"));
  dialog.addEventListener("submit", async event => {
    event.preventDefault();
    if (mode === "waking") return;
    const mine = ++attempt;
    const submit = part("submit");
    const label = submit.textContent;
    part("error").textContent = "";
    submit.disabled = true;
    submit.textContent = "Testing…";
    try {
      const url = mode === "enter" ? wisp.normalize(part("input").value) : mode === "lost" ? wisp.current() : wisp.pending;
      if (canSleep(url)) part("note").textContent = WAKE_NOTE;
      await reach(url, mine);
      if (mine !== attempt) return; // cancelled while testing
      checkedAt = Date.now();
      if (mode === "lost") return openWaitingPage();
      const replaced = wisp.current();
      wisp.save(url);
      dialog.close();
      // An open connection keeps its old server until the page reloads.
      if (replaced && replaced !== wisp.current()) location.reload();
    } catch (error) {
      if (mine === attempt) part("error").textContent = error.message;
    } finally {
      // Closing the window also ends the attempt, and open() resets the button.
      if (mine === attempt) {
        submit.disabled = false;
        submit.textContent = label;
        part("note").textContent = "";
      }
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
      const sleepy = canSleep(wisp.current());
      wisp.test(wisp.current(), sleepy ? 4000 : undefined) // show the notice sooner
        .then(() => { checkedAt = Date.now(); }, () => {
          if (dialog.open) return;
          if (sleepy) void waitForWake(); else open("lost");
        })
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
