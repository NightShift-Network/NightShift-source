// Small surprises for the new tab page, plus the hidden nightshift://moon page.
// Everything is worked out on the device and nothing is requested.
(() => {
  const DAY = 86_400_000;
  const HOUR = 3_600_000;
  const SKY_KEY = "nightshift-night-sky";
  const FOUND_KEY = "nightshift-secrets";
  const LATE_LINES = ["Night shift's on.", "Still up? Same.", "The quiet hours.", "Nobody here but us and the moon."];
  const WISHES = ["Someone will finally fix that bug.", "A good song is about to find you.", "The next page will load on the first try.", "You will find the tab you were looking for.", "Tomorrow starts slower than you think.", "Something you lost is in the last place you’d look.", "A snack is closer than you think.", "Your battery will last just long enough."];
  const sin = degrees => Math.sin(degrees * Math.PI / 180);
  const turn = degrees => ((degrees % 360) + 360) % 360;

  // How far the moon is ahead of the sun, in degrees: 0 is new, 180 is full.
  // Short form of Meeus, Astronomical Algorithms, chapter 48.
  function moonAngle(time) {
    const days = time / DAY - 10_957.5; // since noon UTC on 1 January 2000
    const moon = 297.850 + 12.19074912 * days;
    const sunOrbit = 357.529 + 0.98560028 * days;
    const moonOrbit = 134.963 + 13.06499295 * days;
    return turn(moon + 6.289 * sin(moonOrbit) - 2.100 * sin(sunOrbit) + 1.274 * sin(2 * moon - moonOrbit)
      + 0.658 * sin(2 * moon) + 0.214 * sin(2 * moonOrbit) + 0.110 * sin(moon));
  }

  function moonPhase(time = Date.now()) {
    const angle = moonAngle(time);
    const names = ["New moon", "Waxing crescent", "First quarter", "Waxing gibbous", "Full moon", "Waning gibbous", "Last quarter", "Waning crescent"];
    // New, full and the quarters are moments, so name them for about 18 hours
    // either side (the angle grows 12 degrees a day). That covers the whole night.
    const quarter = Math.round(angle / 90);
    const close = Math.abs(angle - quarter * 90) <= 9.5;
    const name = names[close ? (quarter % 4) * 2 : Math.floor(angle / 90) * 2 + 1];
    let nextFull = time;
    while (!(moonAngle(nextFull) < 180 && moonAngle(nextFull + HOUR) >= 180)) nextFull += HOUR;
    return { angle, name, lit: (1 - Math.cos(angle * Math.PI / 180)) / 2, nextFull };
  }

  // The lit part of a moon of radius 90 centred on 100,100, seen from the north.
  function moonPath(angle) {
    const waning = angle > 180;
    const edge = Math.abs(Math.cos(angle * Math.PI / 180)) * 90;
    const gibbous = angle > 90 && angle < 270;
    const limb = waning ? 0 : 1;
    return `M100 10A90 90 0 0 ${limb} 100 190A${edge.toFixed(2)} 90 0 0 ${gibbous ? limb : 1 - limb} 100 10Z`;
  }

  function renderMoon(container) {
    const { angle, name, lit, nextFull } = moonPhase();
    const figure = document.createElement("div");
    figure.className = "moon";
    figure.innerHTML = `<svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="90"/><path d="${moonPath(angle)}"/></svg><strong></strong><p></p><small>As seen from the Northern Hemisphere. You found a secret page.</small>`;
    figure.querySelector("strong").textContent = name;
    const date = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(nextFull);
    figure.querySelector("p").textContent = `${Math.round(lit * 100)}% lit · Next full moon: ${date}`;
    container.append(figure);
  }

  // A line for the new tab page about half the time from midnight to 5 AM.
  function lateLine(hour = new Date().getHours(), random = Math.random) {
    return hour < 5 && random() < 0.5 ? LATE_LINES[Math.floor(random() * LATE_LINES.length)] : "";
  }

  // Calls done() on the seventh click when each follows the last within a second.
  function sevenClicks(done) {
    let count = 0;
    let last = -Infinity;
    return (now = Date.now()) => {
      count = now - last <= 1000 ? count + 1 : 1;
      last = now;
      if (count < 7) return;
      count = 0;
      done();
    };
  }

  // Nights when the sky looks different, by local month and day.
  const METEORS = [["Quadrantid", 1, 3, 4], ["Lyrid", 4, 21, 23], ["Perseid", 8, 11, 13], ["Orionid", 10, 20, 22], ["Geminid", 12, 13, 14]];
  function skyEvent(date = new Date()) {
    const month = date.getMonth() + 1;
    const day = date.getDate();
    if ((month === 12 && day === 31) || (month === 1 && day === 1)) return { kind: "fireworks", text: "Happy New Year!" };
    const shower = METEORS.find(([, when, first, last]) => month === when && day >= first && day <= last);
    if (shower) return { kind: "meteors", text: `The ${shower[0]} meteors are out tonight.` };
    if (moonPhase(date.getTime()).name === "Full moon") return { kind: "full-moon", text: "It’s a full moon tonight." };
    return null;
  }

  // The secrets people can collect: name, what it is, and a hint until found.
  const SECRETS = {
    stars: ["Night sky", "Seven quick clicks on the logo bring out the stars.", "The moon up in the corner likes attention. Lots of it."],
    moon: ["Tonight’s moon", "nightshift://moon shows the real moon.", "Some pages aren’t on any list. Try naming what’s in our logo."],
    wish: ["Make a wish", "You caught a shooting star.", "When the stars are out, be quick."],
    late: ["Night shift", "You were here between midnight and 5 AM.", "Some words only show up when most people are asleep."],
    astronaut: ["Lost astronaut", "You waved at someone who took a wrong turn.", "Someone is floating around on a page that doesn’t exist."],
    event: ["Special night", "You saw the sky on a full moon, a meteor shower or New Year’s.", "The sky isn’t the same every night. Check a calendar."],
  };

  function foundSecrets() {
    try {
      const saved = JSON.parse(localStorage.getItem(FOUND_KEY) || "[]");
      return Object.keys(SECRETS).filter(id => saved.includes(id));
    } catch { return []; }
  }

  // Saves a secret and returns what to tell the person, or "" if it isn't new.
  function discover(id) {
    const found = foundSecrets();
    if (found.includes(id)) return "";
    try { localStorage.setItem(FOUND_KEY, JSON.stringify([...found, id])); } catch { return ""; }
    return `Secret ${found.length + 1} of ${Object.keys(SECRETS).length} found. See nightshift://secrets`;
  }

  function renderSecrets(container) {
    const found = foundSecrets();
    const total = Object.keys(SECRETS).length;
    const count = document.createElement("p");
    count.className = "internal-note";
    count.textContent = found.length === total ? "You found them all. Go get some sleep." : `${found.length} of ${total} found.`;
    container.append(count);
    for (const [id, [name, about, hint]] of Object.entries(SECRETS)) {
      const known = found.includes(id);
      const row = document.createElement("article");
      row.className = `internal-row secret${known ? " found" : ""}`;
      row.innerHTML = '<span class="secret-star" aria-hidden="true">✦</span><div class="internal-row-copy"><strong></strong><small></small></div>';
      row.querySelector("strong").textContent = known ? name : "Not found yet";
      row.querySelector("small").textContent = known ? about : hint;
      container.append(row);
    }
  }

  const add = (parent, tag, className, style = "") => {
    const element = document.createElement(tag);
    element.className = className;
    element.style.cssText = style;
    parent.append(element);
    return element;
  };

  function showSky(on, event) {
    const sky = document.querySelector("#night-sky");
    sky.replaceChildren();
    sky.hidden = !on;
    document.querySelector("#home-view").classList.toggle("starry", on);
    if (!on) return;
    const random = (from, to) => from + Math.random() * (to - from);
    for (let index = 0; index < 90; index++) {
      const size = random(1, 2.8);
      add(sky, "i", "star", `left:${random(0, 100)}%;top:${random(0, 100)}%;width:${size}px;height:${size}px;animation-duration:${random(2.5, 6.5)}s;animation-delay:${-random(0, 6)}s`);
    }
    if (event?.kind === "full-moon") add(sky, "i", "sky-moon");
    if (event?.kind === "fireworks") {
      const colors = ["#b9f37c", "#ffd479", "#8fd3ff", "#ff9fb0"];
      for (let index = 0; index < 5; index++) {
        const sparks = Array.from({ length: 24 }, (_, spark) => {
          const radius = spark % 2 ? 70 : 42;
          const angle = spark * 15 * Math.PI / 180;
          return `${(Math.cos(angle) * radius).toFixed(1)}px ${(Math.sin(angle) * radius).toFixed(1)}px ${colors[(index + spark % 2) % colors.length]}`;
        }).join(",");
        add(sky, "i", "firework", `left:${10 + index * 20}%;top:${random(12, 45)}%;box-shadow:${sparks};animation-delay:${index * 1.3}s`);
      }
    }
    const meteors = event?.kind === "meteors" ? 6 : 1;
    for (let index = 0; index < meteors; index++) {
      const place = () => `left:${random(25, 90)}%;top:${random(0, 40)}%;animation-delay:${index * 2.3}s`;
      const shooting = add(sky, "b", "shooting-star", place());
      shooting.addEventListener("animationiteration", () => { shooting.style.cssText = place(); });
    }
  }

  // The stars sit behind the page, so look for one under the pointer.
  function catchStar(x, y) {
    const near = 30;
    const star = [...document.querySelectorAll("#night-sky .shooting-star")].find(item => {
      const box = item.getBoundingClientRect();
      return Number(getComputedStyle(item).opacity) > 0.1 && x > box.left - near && x < box.right + near && y > box.top - near && y < box.bottom + near;
    });
    if (star) star.style.visibility = "hidden"; // until its next flight
    return Boolean(star);
  }

  function startSky(notify) {
    const home = document.querySelector("#home-view");
    let on = false;
    try { on = localStorage.getItem(SKY_KEY) === "on"; } catch {}
    const open = event => {
      showSky(true, event);
      const stars = discover("stars");
      return (event && discover("event")) || stars;
    };
    if (on) {
      const news = open(skyEvent());
      if (news) notify(news, 5000);
    }
    const click = sevenClicks(() => {
      on = !on;
      try { on ? localStorage.setItem(SKY_KEY, "on") : localStorage.removeItem(SKY_KEY); } catch {}
      if (!on) {
        showSky(false);
        notify("Good night, stars.");
        return;
      }
      const event = skyEvent();
      const news = open(event);
      notify([event?.text || "The stars came out.", news].filter(Boolean).join(" "), news ? 5000 : 3000);
    });
    document.querySelector(".brand").addEventListener("click", () => {
      if (!home.classList.contains("hidden")) click();
    });
    home.addEventListener("pointerdown", event => {
      if (!on || event.target.closest("a, button, form") || !catchStar(event.clientX, event.clientY)) return;
      home.querySelector(".hero-tagline").textContent = WISHES[Math.floor(Math.random() * WISHES.length)];
      const news = discover("wish");
      notify(["You caught a star.", news].filter(Boolean).join(" "), news ? 5000 : 2300);
    });
  }

  window.NightShiftEasterEggs = { moonPhase, moonPath, renderMoon, lateLine, sevenClicks, skyEvent, discover, renderSecrets, startSky };
})();
