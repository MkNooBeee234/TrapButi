"use client";
import { apiFetch, endpoint } from "../../components/api-client";
import { useState, useEffect } from "react";
import { Download, CalendarDays } from "lucide-react";
import { Card, Button } from "../../components/ui";
import "./reports.css";
type Data = {
  weeks: string[];
  report?: {
    week: string;
    end: string;
    designs: number;
    downloads: number;
    repeats: number;
    rows: {
      shop: string;
      phone: string;
      design: string;
      time: string;
      downloads: number | null;
      repeat: boolean;
    }[];
  };
};
export function WeeklyReports({
  t,
}: {
  t: (en: string, hi: string) => string;
}) {
  const [week, select] = useState(""),
    [data, save] = useState<Data>(),
    [error, fail] = useState(false),
    [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    save(undefined);
    fail(false);
    apiFetch("/api/reports?week=" + encodeURIComponent(week), {
      signal: controller.signal,
      cache: "no-store",
    })
      .then((res) => {
        if (!res.ok) throw Error();
        return res.json();
      })
      .then((value) => {
        if (!controller.signal.aborted) save(value);
      })
      .catch(() => {
        if (!controller.signal.aborted) fail(true);
      });
    return () => controller.abort();
  }, [week, attempt]);
  const r = data?.report;
  const format = (date: string) =>
    new Date(date).toLocaleDateString(t("en-IN", "hi-IN"), {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  return (
    <div className="weekly">
      <Card>
        <div className="reportHead">
          <h2>
            <CalendarDays size={20} />
            {t("Weekly reports", "साप्ताहिक रिपोर्ट")}
          </h2>
          {r && (
            <a
              className="btn primary"
              href={endpoint("/api/reports?pdf=1&week=" + r.week)}
              download
            >
              <Download size={16} />
              {t("Download PDF", "PDF डाउनलोड करें")}
            </a>
          )}
        </div>
        <p>
          {t(
            "Every Monday at 9 AM IST · Dashboard and email · Saved for one year",
            "हर सोमवार सुबह 9 बजे भारतीय समय पर · डैशबोर्ड और ईमेल · एक वर्ष तक उपलब्ध",
          )}
        </p>
        {error ? (
          <Button
            onClick={() => {
              select("");
              retry((n) => n + 1);
            }}
          >
            {t("Report unavailable. Retry", "रिपोर्ट उपलब्ध नहीं है। फिर कोशिश करें")}
          </Button>
        ) : !data ? (
          <p role="status">{t("Loading…", "लोड हो रहा है…")}</p>
        ) : !r ? (
          <p>
            {t(
              "Your first report will appear after the week ends.",
              "सप्ताह समाप्त होने के बाद आपकी पहली रिपोर्ट यहाँ दिखाई देगी।",
            )}
          </p>
        ) : (
          <>
            <select
              aria-label={t("Reporting week", "रिपोर्ट का सप्ताह")}
              value={r.week}
              onChange={(e) => select(e.target.value)}
            >
              {data.weeks.map((w) => (
                <option key={w} value={w}>
                  {format(w)} –{" "}
                  {format(new Date(Date.parse(w) + 518400000).toISOString())}
                </option>
              ))}
            </select>
            <div className="reportStats">
              {[r.designs, r.rows.length, r.repeats, r.downloads].map(
                (n, i) => (
                  <div key={i}>
                    <strong>{n}</strong>
                    {
                      [
                        t("Designs", "डिज़ाइन"),
                        t("Shares", "कुल शेयर"),
                        t("Repeat shares", "दोबारा साझा"),
                        t("Link downloads", "लिंक डाउनलोड"),
                      ][i]
                    }
                  </div>
                ),
              )}
            </div>
            {r.rows.length ? (
              <>
                <div className="reportRows">
                  {r.rows.map((row, i) => (
                    <article key={i}>
                      <b>{row.design}</b>
                      <div>
                        {row.shop}
                        <small>{row.phone}</small>
                      </div>
                      <div>
                        {row.time} IST
                        <small>
                          {row.repeat
                            ? t("Repeat share", "दोबारा साझा")
                            : t("First share", "पहली बार साझा")}
                        </small>
                      </div>
                      <span>
                        {row.downloads === null
                          ? t("PNG · Untracked", "PNG · गिनती उपलब्ध नहीं")
                          : t("Downloads · ", "डाउनलोड · ") + row.downloads}
                      </span>
                    </article>
                  ))}
                </div>
                <small>
                  {t(
                    "Counts reflect shares created and link downloads started by Sunday night. Repeats include earlier weeks.",
                    "रविवार रात तक बनाए गए शेयर और शुरू हुए लिंक डाउनलोड गिने जाते हैं। दोबारा साझा करने में पुराने सप्ताह भी शामिल हैं।",
                  )}
                </small>
              </>
            ) : (
              <p>{t("No shares this week.", "इस सप्ताह कोई शेयर नहीं।")}</p>
            )}
          </>
        )}
      </Card>
    </div>
  );
}
