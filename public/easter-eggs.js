// Small surprises for the new tab page, plus the hidden nightshift://moon page.
// Everything is worked out on the device and nothing is requested.
(() => {
  const DAY = 86_400_000;
  const HOUR = 3_600_000;
  const DEGREES_PER_DAY = 12.19; // how fast the moon pulls ahead of the sun
  const SKY_KEY = "nightshift-night-sky";
  const LATE_LINES = ["Night shift's on.", "Still up? Same.", "The quiet hours.", "Nobody here but us and the moon."];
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
    // New, full and the quarters are moments, so name them for about a day.
    const quarter = Math.round(angle / 90);
    const close = Math.abs(angle - quarter * 90) <= DEGREES_PER_DAY / 2;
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

  function showSky(on) {
    const sky = document.querySelector("#night-sky");
    if (on && !sky.childElementCount) {
      for (let index = 0; index < 90; index++) {
        const star = document.createElement("i");
        const size = 1 + Math.random() * 1.8;
        star.style.cssText = `left:${Math.random() * 100}%;top:${Math.random() * 100}%;width:${size}px;height:${size}px;animation-duration:${2.5 + Math.random() * 4}s;animation-delay:${-Math.random() * 6}s`;
        sky.append(star);
      }
      const shooting = document.createElement("b");
      shooting.addEventListener("animationiteration", () => {
        shooting.style.left = `${25 + Math.random() * 65}%`;
        shooting.style.top = `${Math.random() * 35}%`;
      });
      sky.append(shooting);
    }
    sky.hidden = !on;
    document.querySelector("#home-view").classList.toggle("starry", on);
  }

  function startSky(notify) {
    let on = false;
    try { on = localStorage.getItem(SKY_KEY) === "on"; } catch {}
    showSky(on);
    const click = sevenClicks(() => {
      on = !on;
      showSky(on);
      try { on ? localStorage.setItem(SKY_KEY, "on") : localStorage.removeItem(SKY_KEY); } catch {}
      notify(on ? "The stars came out." : "Good night, stars.");
    });
    document.querySelector(".brand").addEventListener("click", () => {
      if (!document.querySelector("#home-view").classList.contains("hidden")) click();
    });
  }

  window.NightShiftEasterEggs = { moonPhase, moonPath, renderMoon, lateLine, sevenClicks, startSky };
})();
