// Googleカレンダー(公開)から予定を取得してJSONで返すAPI
// カレンダーを変更したい場合は CALENDAR_ID を差し替えてください
const CALENDAR_ID =
  "b35ae5d035555c8d03800735415b80c3197b1f3cf5a9838beda1f91eede002d9@group.calendar.google.com";

const ical = require("node-ical");

module.exports = async (req, res) => {
  try {
    const url =
      "https://calendar.google.com/calendar/ical/" +
      encodeURIComponent(CALENDAR_ID) +
      "/public/basic.ics";

    const data = await ical.async.fromURL(url);

    // 取得範囲: 先月1日 〜 4ヶ月後末
    const now = new Date();
    const rangeStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const rangeEnd = new Date(now.getFullYear(), now.getMonth() + 4, 0, 23, 59);

    const events = [];

    for (const key of Object.keys(data)) {
      const ev = data[key];
      if (!ev || ev.type !== "VEVENT") continue;

      const durationMs =
        ev.end && ev.start ? ev.end.getTime() - ev.start.getTime() : 0;

      if (ev.rrule) {
        // 繰り返し予定を展開
        const dates = ev.rrule.between(rangeStart, rangeEnd, true);
        const exdates = ev.exdate
          ? Object.values(ev.exdate).map((d) => new Date(d).toISOString().slice(0, 10))
          : [];
        for (const d of dates) {
          const iso = d.toISOString().slice(0, 10);
          if (exdates.includes(iso)) continue;
          events.push(makeEvent(ev, d, durationMs));
        }
      } else if (ev.start >= rangeStart && ev.start <= rangeEnd) {
        events.push(makeEvent(ev, ev.start, durationMs));
      }
    }

    events.sort((a, b) => (a.start < b.start ? -1 : 1));

    // CDNで10分キャッシュ(カレンダー更新は最大10分で反映)
    res.setHeader("Cache-Control", "s-maxage=600, stale-while-revalidate=1200");
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.status(200).json({ ok: true, events });
  } catch (e) {
    res.status(200).json({ ok: false, error: String(e) });
  }
};

function makeEvent(ev, start, durationMs) {
  const s = new Date(start);
  const allDay = ev.datetype === "date";
  return {
    title: (ev.summary || "").trim(),
    location: (ev.location || "").trim(),
    description: (ev.description || "").trim(),
    start: s.toISOString(),
    end: new Date(s.getTime() + durationMs).toISOString(),
    allDay,
  };
}
