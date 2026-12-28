import { useState } from "react";
import type { Designer } from "./page";
const day = 86400000;
export function istDay(time: number) {
  return Math.floor((time + 19800000) / day);
}
export const ratio = (d: Designer) => Number(d.used) / Number(d.limitBytes);
export const nearLimit = (d: Designer) =>
  d.status === "ACTIVE" && ratio(d) >= 0.9;
export function Overview({
  people,
  t,
  select,
  tab,
}: {
  people: Designer[];
  t: (en: string, hi: string) => string;
  select: (filter: string) => void;
  tab: string;
}) {
  const [days, setDays] = useState(7);
  const active = people.filter((d) => d.status === "ACTIVE");
  const total = active.reduce((n, d) => n + Number(d.limitBytes), 0);
  const used = active.reduce((n, d) => n + Number(d.used), 0);
  const mb = (bytes: number) =>
    (bytes / 1e6).toLocaleString("en-IN", { maximumFractionDigits: 1 });
  const today = istDay(Date.now());
  const series = Array.from({ length: days }, (_, i) => ({
    date: today - days + 1 + i,
    count: 0,
  }));
  for (const d of people) {
    const point = series[istDay(Date.parse(d.createdAt)) - today + days - 1];
    if (point) point.count++;
  }
  const peak = Math.max(1, ...series.map((p) => p.count));
  const label = (date: number) =>
    new Date(date * day).toLocaleDateString(t("en-IN", "hi-IN"), {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
  const cards: [string, string, number][] = [
    ["ACTIVE", t("Active designers", "सक्रिय डिज़ाइनर"), active.length],
    [
      "PENDING",
      t("Awaiting approval", "मंज़ूरी लंबित"),
      people.filter((d) => d.status === "PENDING").length,
    ],
    [
      "REQUESTS",
      t("Storage requests", "स्टोरेज अनुरोध"),
      people.filter((d) => d.status !== "DELETED" && d.requests.length).length,
    ],
    [
      "NEAR",
      t("Active at ≥90% storage", "90% या अधिक स्टोरेज वाले सक्रिय खाते"),
      people.filter(nearLimit).length,
    ],
  ];
  return (
    <section
      className="adminOverview"
      aria-label={t("Account overview", "खातों का सारांश")}
    >
      <div className="metrics">
        {cards.map(([key, title, count]) => (
          <button
            className="card"
            key={key}
            aria-pressed={key === tab}
            onClick={() => select(key)}
          >
            <span>{title}</span>
            <b>{count}</b>
          </button>
        ))}
      </div>
      <div className="adminCharts">
        <div className="card">
          <div className="trendHead">
            <b>
              {t("New accounts", "नए खाते")} ·{" "}
              {series.reduce((n, r) => n + r.count, 0)}
            </b>
            <select
              value={days}
              aria-label={t("Period", "अवधि")}
              onChange={(e) => setDays(Number(e.target.value))}
            >
              {[7, 30].map((n) => (
                <option key={n} value={n}>
                  {n} {t("days", "दिन")}
                </option>
              ))}
            </select>
          </div>
          <div className="adminBars">
            {series.map((p) => {
              const title = label(p.date) + " · " + p.count;
              return (
                <button
                  key={p.date}
                  title={title}
                  aria-label={title}
                  aria-pressed={tab === "day" + p.date}
                  onClick={() => select("day" + p.date)}
                >
                  <span
                    style={{
                      height: Math.max(5, (100 * p.count) / peak) + "%",
                    }}
                  />
                </button>
              );
            })}
          </div>
          <div className="trendHead">
            <small>{label(series[0].date)}</small>
            <small>{t("Select a day · IST", "दिन चुनें · भारतीय समय")}</small>
            <small>{label(today)}</small>
          </div>
        </div>
        <div className="card">
          <b>{t("Active account storage", "सक्रिय खातों का स्टोरेज")}</b>
          <strong>
            {total ? ((100 * used) / total).toFixed(1) + "%" : "—"}
          </strong>
          <progress
            value={used}
            max={total || 1}
            aria-label={t("Storage used", "इस्तेमाल किया गया स्टोरेज")}
          />
          <small>
            {mb(used)} / {mb(total)} MB
          </small>
        </div>
      </div>
    </section>
  );
}
