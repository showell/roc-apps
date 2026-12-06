// Manitou's events, for both pages (index.html and mobile.html).
//
// EVENTS below is the one list to edit. The pages show the events from it:
// the ones in the next seven days in full, later ones folded under "Later".
// Dates and times are Rockledge's (America/New_York), whatever the visitor's
// own time zone.
//
// A repeating event:
//   { name: "Bingo", from: "2026-09-13", weeks: 2, start: "21:00", end: "22:00" }
//     from   the date of its first night; it repeats on that weekday
//     weeks  1 for every week, 2 for every other week
//     start, end  24-hour times; an end after midnight is written as "01:00"
//     skip   (optional) dates it isn't on, ["2026-12-26"]
//     until  (optional) the date of its last night
// A one-time event:
//   { name: "Street Fighter 6 tournament", on: "2026-11-14", start: "22:00", end: "23:00" }
// Either may carry a note, shown after the name: note: "hosted by Zach".
//
// Keep this list the same as the bar's Google Calendar, which is what people
// who subscribe see.
const EVENTS = [
  { name: "Karaoke & open mic", from: "2026-09-11", weeks: 1, start: "20:30", end: "23:30" },
  { name: "Pool tournament", from: "2026-10-31", weeks: 1, start: "20:30", end: "23:30" },
  { name: "Trivia", from: "2026-09-06", weeks: 2, start: "21:00", end: "22:00" },
  { name: "Bingo", from: "2026-09-13", weeks: 2, start: "21:00", end: "22:00" },
];

// How far ahead the pages look, in days; the first SOON of them are shown
// without a click.
const AHEAD = 42;
const SOON = 7;

(function () {
  const DAY = 86400000;
  const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  // A "YYYY-MM-DD" date as a day number (days since 1970-01-01).
  function dayNumber(date) {
    const [y, m, d] = date.split("-").map(Number);
    return Date.UTC(y, m - 1, d) / DAY;
  }
  function minutes(time) {
    const [h, m] = time.split(":").map(Number);
    return h * 60 + m;
  }
  // "20:30" as "8:30pm", "21:00" as "9pm".
  function clock(time) {
    const [h, m] = time.split(":").map(Number);
    const hour = h % 12 === 0 ? 12 : h % 12;
    return hour + (m ? ":" + String(m).padStart(2, "0") : "") + (h < 12 ? "am" : "pm");
  }

  // Today in Rockledge, as a day number, and the minutes past midnight there.
  const parts = {};
  for (const p of new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date())) parts[p.type] = p.value;
  const today = dayNumber(parts.year + "-" + parts.month + "-" + parts.day);
  const nowMinutes = Number(parts.hour) * 60 + Number(parts.minute);

  // Every night of every event from today to AHEAD days on, in order; an
  // event that has ended tonight is left out.
  function nights() {
    const found = [];
    for (const e of EVENTS) {
      const skip = (e.skip || []).map(dayNumber);
      const ended = (day) => day === today && nowMinutes >= (minutes(e.end) <= minutes(e.start) ? 24 * 60 : minutes(e.end));
      const add = (day) => { if (!skip.includes(day) && !ended(day)) found.push({ day, e }); };
      if (e.on) {
        const day = dayNumber(e.on);
        if (day >= today && day < today + AHEAD) add(day);
      } else {
        const first = dayNumber(e.from);
        const last = e.until ? dayNumber(e.until) : Infinity;
        const step = 7 * (e.weeks || 1);
        let day = first;
        if (day < today) day += Math.ceil((today - day) / step) * step;
        for (; day < today + AHEAD && day <= last; day += step) add(day);
      }
    }
    return found.sort((a, b) => a.day - b.day || minutes(a.e.start) - minutes(b.e.start));
  }

  // "Tonight", "Tomorrow", "Friday" (this week) or "Fri, Dec 18".
  function when(day, e) {
    if (day === today) return minutes(e.start) >= 17 * 60 ? "Tonight" : "Today";
    if (day === today + 1) return "Tomorrow";
    const date = new Date(day * DAY);
    const weekday = WEEKDAYS[date.getUTCDay()];
    if (day < today + SOON) return weekday;
    return weekday.slice(0, 3) + ", " + MONTHS[date.getUTCMonth()] + " " + date.getUTCDate();
  }

  function item(night, first, startOnly) {
    const li = document.createElement("li");
    if (first) li.className = "next";
    const day = document.createElement("span");
    day.className = "when";
    day.textContent = when(night.day, night.e);
    const what = document.createElement("span");
    what.className = "what";
    what.textContent = night.e.name + (night.e.note ? " (" + night.e.note + ")" : "");
    const time = document.createElement("span");
    time.className = "time";
    time.textContent = startOnly ? clock(night.e.start) : clock(night.e.start) + "–" + clock(night.e.end);
    li.append(day, " ", what, " ", time);
    return li;
  }
  function list(items, firstIsNext, startOnly) {
    const ol = document.createElement("ol");
    ol.className = "nights";
    items.forEach((n, i) => ol.append(item(n, firstIsNext && i === 0, startOnly)));
    return ol;
  }

  const all = nights();
  const soon = all.filter((n) => n.day < today + SOON);
  const later = all.filter((n) => n.day >= today + SOON);

  // data-events="soon": this week's nights, at most data-most of them;
  // data-times="start" shows when each starts, not its start and end.
  for (const box of document.querySelectorAll('[data-events="soon"]')) {
    const most = Number(box.dataset.most || soon.length);
    box.replaceChildren(soon.length
      ? list(soon.slice(0, most), true, box.dataset.times === "start")
      : Object.assign(document.createElement("p"), { textContent: "Nothing on the calendar this week." }));
  }
  // data-events="later": the nights after this week, folded.
  for (const box of document.querySelectorAll('[data-events="later"]')) {
    if (!later.length) { box.replaceChildren(); continue; }
    const details = document.createElement("details");
    const summary = document.createElement("summary");
    summary.textContent = "Later (" + later.length + ")";
    details.append(summary, list(later, false));
    box.replaceChildren(details);
  }
})();
