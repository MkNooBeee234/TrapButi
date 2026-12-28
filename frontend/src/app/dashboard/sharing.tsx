"use client";
import { apiFetch, endpoint } from "../../components/api-client";
import { useEffect, useState } from "react";
import { Download, Copy, Link2, Search, Share2 } from "lucide-react";
import { Button, Field } from "../../components/ui";
import "./sharing.css";
type Trader = { id: string; shopName: string; number: string };
type Result = {
  shareId?: string;
  url?: string;
  expiresAt?: string;
  previous?: { id: string; createdAt: string };
  error?: string;
};
type T = (en: string, hi: string) => string;
function date(v: string) {
  return (
    new Date(v).toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      dateStyle: "medium",
      timeStyle: "short",
    }) + " IST"
  );
}
function DownloadCopy({ id, t }: { id: string; t: T }) {
  return (
    <a
      className="btn"
      href={endpoint("/api/sharing/download?id=" + id)}
      download
    >
      <Download />
      {t("Download PNG", "PNG डाउनलोड करें")}
    </a>
  );
}
export function Sharing({
  designId,
  t,
  refresh,
  lock,
}: {
  designId: string;
  t: T;
  refresh: () => void;
  lock: (v: boolean) => void;
}) {
  const [open, setOpen] = useState(false),
    [page, setPage] = useState(0),
    [query, setQuery] = useState("");
  const [traders, setTraders] = useState<Trader[]>([]),
    [total, setTotal] = useState(0),
    [failed, setFailed] = useState(false);
  const [selected, select] = useState<Trader[]>([]),
    [method, choose] = useState("PNG"),
    [passwords, password] = useState<Record<string, string>>({});
  const [review, setReview] = useState(false),
    [busy, setBusy] = useState(false),
    [results, update] = useState<Record<string, Result>>({}),
    [copied, setCopied] = useState("");
  useEffect(() => {
    if (!open || review) return;
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await apiFetch(
          "/api/traders?" +
            new URLSearchParams({ q: query, page: String(page) }),
          { signal: abort.signal, cache: "no-store" },
        );
        if (!res.ok) throw Error();
        const data = await res.json();
        if (!abort.signal.aborted) {
          setTraders(data.items);
          setTotal(data.total);
          setFailed(false);
        }
      } catch {
        if (!abort.signal.aborted) setFailed(true);
      }
    }, 150);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [query, page, open, review]);
  const link = method === "LINK";
  const success = selected.filter((x) => results[x.id]?.shareId).length;
  async function generate(group: Trader[]) {
    if (busy) return;
    setBusy(true);
    lock(true);
    try {
      for (const trader of group) {
        const id = trader.id;
        if (results[id]?.shareId) continue;
        let result: Result;
        try {
          const res = await apiFetch("/api/sharing/create", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              designId,
              traderId: id,
              method,
              password: link ? passwords[id] : undefined,
              confirmedShareId: results[id]?.previous?.id,
            }),
          });
          const data = await res.json();
          if (res.ok) result = data;
          else if (data.message === "confirmReshare")
            result = { previous: data.previous };
          else
            result = {
              error:
                data.message === "quota"
                  ? t("Storage limit reached.", "स्टोरेज भर गया।")
                  : t(
                      "Could not create copy. Check history before retrying.",
                      "प्रति नहीं बनी। दोबारा प्रयास से पहले इतिहास देखें।",
                    ),
            };
        } catch {
          result = {
            error: t(
              "Connection lost. Check sharing history.",
              "कनेक्शन टूटा। इतिहास देखें।",
            ),
          };
        }
        update((old) => ({ ...old, [id]: result }));
      }
    } finally {
      lock(false);
      setBusy(false);
      refresh();
    }
  }
  if (!open)
    return (
      <Button className="primary startShare" onClick={() => setOpen(true)}>
        <Share2 />
        {t("Share design", "डिज़ाइन साझा करें")}
      </Button>
    );
  return (
    <div className="shareBox">
      {!review ? (
        <>
          <h2>{t("Select traders", "व्यापारी चुनें")}</h2>
          <label className="search">
            <Search />
            <input
              aria-label={t("Find trader", "व्यापारी खोजें")}
              placeholder={t("Shop or number", "दुकान या नंबर")}
              value={query}
              maxLength={150}
              onChange={(e) => {
                setPage(0);
                setQuery(e.target.value);
              }}
            />
          </label>
          <div className="choices">
            {failed
              ? t("Unable to load traders.", "सूची उपलब्ध नहीं है।")
              : traders.map((x) => (
                  <label key={x.id}>
                    <input
                      type="checkbox"
                      checked={selected.some((y) => y.id === x.id)}
                      onChange={(e) =>
                        select(
                          e.target.checked
                            ? [...selected, x]
                            : selected.filter((y) => y.id !== x.id),
                        )
                      }
                    />
                    <span>
                      {x.shopName}
                      <small>{x.number}</small>
                    </span>
                  </label>
                ))}
            {!failed && !traders.length && (
              <a href="#traders">
                {t("No matches. Manage traders", "कोई परिणाम नहीं। व्यापारी देखें")}
              </a>
            )}
          </div>
          {total > 20 && (
            <div className="paging">
              <Button disabled={!page} onClick={() => setPage(page - 1)}>
                {t("Previous", "पिछला")}
              </Button>
              {page + 1}
              <Button
                disabled={(page + 1) * 20 >= total}
                onClick={() => setPage(page + 1)}
              >
                {t("Next", "अगला")}
              </Button>
            </div>
          )}
          <div className="methods">
            <Button aria-pressed={!link} onClick={() => choose("PNG")}>
              <Download />
              PNG
            </Button>
            <Button aria-pressed={link} onClick={() => choose("LINK")}>
              <Link2 />
              {t("Private link", "निजी लिंक")}
            </Button>
          </div>
          <Button
            className="primary"
            disabled={!selected.length}
            onClick={() => setReview(true)}
          >
            {t("Review", "समीक्षा करें")} ({selected.length})
          </Button>
        </>
      ) : (
        <>
          <h2>
            {link
              ? t("Private links", "निजी लिंक")
              : t("Marked PNGs", "चिह्नित PNG")}
          </h2>
          <p>
            {link
              ? t(
                  "Each link lasts 24 hours and allows 3 downloads. Copy links before closing. Send passwords separately.",
                  "हर लिंक 24 घंटे में 3 डाउनलोड के लिए है। बंद करने से पहले लिंक कॉपी करें। पासवर्ड अलग भेजें।",
                )
              : t(
                  "Download each copy and send it as a document to preserve tracking.",
                  "हर प्रति डाउनलोड करके दस्तावेज़ के रूप में भेजें ताकि ट्रैकिंग बनी रहे।",
                )}
          </p>
          {selected.map((x) => {
            const r = results[x.id];
            return (
              <section key={x.id}>
                <strong>{x.shopName}</strong>
                <small>{x.number}</small>
                {r?.url ? (
                  <>
                    <input
                      aria-label={t("Private link", "निजी लिंक")}
                      readOnly
                      value={r.url}
                      onFocus={(e) => e.target.select()}
                    />
                    <small>{date(r.expiresAt!)}</small>
                    <Button
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(r.url!);
                          setCopied(x.id);
                        } catch {
                          setCopied("!" + x.id);
                        }
                      }}
                    >
                      <Copy />
                      {copied === x.id
                        ? t("Copied", "कॉपी हुआ")
                        : copied === "!" + x.id
                          ? t(
                              "Select and copy the link above",
                              "ऊपर का लिंक चुनकर कॉपी करें",
                            )
                          : t("Copy link", "लिंक कॉपी करें")}
                    </Button>
                  </>
                ) : r?.shareId ? (
                  <DownloadCopy id={r.shareId} t={t} />
                ) : (
                  <>
                    {link && (
                      <Field
                        label={t(
                          "Password · 8–128 characters",
                          "पासवर्ड · 8–128 अक्षर",
                        )}
                        type="password"
                        autoComplete="new-password"
                        maxLength={128}
                        disabled={busy}
                        value={passwords[x.id] || ""}
                        onChange={(e) =>
                          password({ ...passwords, [x.id]: e.target.value })
                        }
                      />
                    )}
                    {r?.previous && (
                      <>
                        <p>
                          {t("Previously shared", "पहले साझा किया")} ·{" "}
                          {date(r.previous.createdAt)}
                        </p>
                        <Button
                          className="primary"
                          disabled={
                            busy || (link && passwords[x.id]?.trim().length < 8)
                          }
                          onClick={() => generate([x])}
                        >
                          {t("Confirm reshare", "दोबारा साझा करें")}
                        </Button>
                      </>
                    )}
                    {r?.error && <p role="alert">{r.error}</p>}
                  </>
                )}
              </section>
            );
          })}
          {busy ? (
            <p role="status">
              {t("Creating copies…", "प्रतियाँ बन रही हैं…")} {success}/
              {selected.length}
            </p>
          ) : !Object.keys(results).length ? (
            <div className="methods">
              <Button onClick={() => setReview(false)}>
                {t("Back", "वापस")}
              </Button>
              <Button
                className="primary"
                disabled={
                  link &&
                  selected.some(
                    (x) => (passwords[x.id] || "").trim().length < 8,
                  )
                }
                onClick={() => generate(selected)}
              >
                {link
                  ? t("Create links", "लिंक बनाएँ")
                  : t("Create PNGs", "PNG बनाएँ")}
              </Button>
            </div>
          ) : (
            <a className="all" href="#history">
              {t("Sharing history", "साझा करने का इतिहास")}
            </a>
          )}
        </>
      )}
    </div>
  );
}
type Row = {
  id: string;
  shopName: string;
  traderNumber: string;
  designCode: string;
  createdAt: string;
  method: string;
  state: string;
  expiresAt: string;
  downloads: number;
};
export function HistoryPanel({ t }: { t: T }) {
  const [page, go] = useState(0),
    [data, set] = useState<{ items: Row[]; more: boolean }>(),
    [failed, fail] = useState(false);
  useEffect(() => {
    let live = true;
    set(undefined);
    async function load() {
      try {
        const res = await apiFetch("/api/sharing/history?page=" + page, {
          cache: "no-store",
        });
        if (!res.ok) throw Error();
        const rows = await res.json();
        if (live) {
          set(rows);
          fail(false);
        }
      } catch {
        if (live) fail(true);
      }
    }
    load();
    const timer = setInterval(load, 30000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [page]);
  const states: Record<string, string> = {
    active: t("Active", "सक्रिय"),
    revoked: t("Revoked", "रद्द"),
    expired: t("Expired", "समाप्त"),
    used: t("Limit reached", "सीमा पूरी"),
  };
  if (failed)
    return (
      <p role="alert">{t("Unable to load history.", "इतिहास उपलब्ध नहीं है।")}</p>
    );
  if (!data) return <p>…</p>;
  return (
    <div className="shareHistory">
      <p>
        {t(
          "Records show copies created, not confirmed delivery.",
          "रिकॉर्ड प्रतियाँ बनने का समय दिखाते हैं। डिलीवरी की पुष्टि नहीं होती।",
        )}
      </p>
      {!data.items.length && (
        <p className="card">
          {t("No shares yet.", "अभी तक साझा नहीं किया गया।")}
        </p>
      )}
      {data.items.map((row) => (
        <article key={row.id} className="card">
          <div>
            <strong>
              {row.designCode} · {row.shopName}
            </strong>
            <small>{row.traderNumber}</small>
          </div>
          <div>
            {row.method === "PNG" ? "PNG" : t("Private link", "निजी लिंक")}
            <small>{date(row.createdAt)}</small>
          </div>
          {row.method === "PNG" ? (
            <DownloadCopy id={row.id} t={t} />
          ) : (
            <div>
              {states[row.state]} · {row.downloads}/3{" "}
              {t("downloads", "डाउनलोड")}
              <small>
                {t("Expiry", "समाप्ति")} · {date(row.expiresAt)}
              </small>
            </div>
          )}
        </article>
      ))}
      {(page > 0 || data.more) && (
        <div className="paging">
          <Button disabled={!page} onClick={() => go(page - 1)}>
            {t("Previous", "पिछला")}
          </Button>
          {page + 1}
          <Button disabled={!data.more} onClick={() => go(page + 1)}>
            {t("Next", "अगला")}
          </Button>
        </div>
      )}
    </div>
  );
}
