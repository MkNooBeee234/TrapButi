"use client";
import { apiFetch } from "../../components/api-client";
import { useCallback, useEffect, useState } from "react";
import {
  LayoutDashboard,
  Images,
  Users,
  History,
  ScanSearch,
  Settings,
  Upload,
  PanelLeft,
  Sun,
  Moon,
  Languages,
  Link2,
  Share2,
  ArrowRight,
  Search,
  MoreHorizontal,
  HardDrive,
  LayoutGrid,
  List,
  ChevronDown,
  Flower2,
} from "lucide-react";
import { Button, Card, Dialog } from "../../components/ui";
import { labels } from "../../translations/labels";

const routes = [
  "dashboard",
  "designs",
  "traders",
  "history",
  "trace",
  "settings",
  "upload",
];
const icons = [
  LayoutDashboard,
  Images,
  Users,
  History,
  ScanSearch,
  Settings,
  Upload,
];
import { Trace } from "./trace";
import { WeeklyReports } from "./reports";
import { Sharing, HistoryPanel } from "./sharing";
import { Traders } from "./traders";
import { Account } from "../../components/auth";
import "./live.css";
import { Profile } from "./profile";
import { Upgrade, type StorageRequest } from "./storage";
import { UploadPanel, PhotoActions } from "./photos";
type Design = {
  uuid: string;
  id: string;
  shares: number;
  src: string | null;
  createdAt: string;
};
type DashboardData = {
  requests: StorageRequest[];
  user: {
    designerPreference?: { language: string; theme: string } | null;
    id: string;
    fullName: string;
    company: string | null;
    email: string;
    whatsapp: string;
  };
  counts: {
    designs: number;
    traders: number;
    active: number;
    used: number;
    capacity: number;
  };
  links: { code: string; expiresAt: string; downloads: number }[];
  week: { designs: number; events: number; today: number };
  gallery: Design[];
  more: boolean;
};
type Popup = "more" | "language" | Design | null;
function Thumbnail({ design, missing }: { design: Design; missing: string }) {
  const [failed, setFailed] = useState("");
  if (!design.src || failed === design.src)
    return (
      <div className="missing">
        <Images />
        {missing}
      </div>
    );
  return (
    <img
      src={design.src}
      alt={design.id}
      referrerPolicy="no-referrer"
      onError={() => setFailed(design.src!)}
    />
  );
}
function Workspace({
  data,
  filter,
  refresh,
}: {
  data: DashboardData;
  refresh: () => void;
  filter: (q: string, n: number) => void;
}) {
  const { user, counts, week, links, gallery } = data;
  const name = user.fullName;
  const [index, setIndex] = useState(0);
  const [page, setPage] = useState(0),
    [dark, setDark] = useState(user.designerPreference?.theme === "DARK"),
    [mini, setMini] = useState(false);
  const [lang, setLang] = useState<"hi" | "en">(
      user.designerPreference?.language === "HI" ? "hi" : "en",
    ),
    [ready, setReady] = useState(false);
  const [sharingBusy, lock] = useState(false);
  const [popup, setPopup] = useState<Popup>(null),
    [query, setQuery] = useState(""),
    [list, setList] = useState(false);
  const [notice, setNotice] = useState("");
  useEffect(() => setNotice(""), [lang]);
  const t = labels[lang];
  useEffect(() => {
    function sync() {
      setPage(Math.max(0, routes.indexOf(location.hash.slice(1))));
      setPopup(null);
      setQuery("");
      setIndex(0);
      setNotice("");
      window.scrollTo(0, 0);
    }
    sync();
    try {
      setMini(localStorage.getItem("tb.mini") === "true");
    } catch {}
    setReady(true);
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  useEffect(() => {
    if (!ready) return;
    document.documentElement.lang = lang;
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    document.title = t.nav[page] + " · TrapButi";
    try {
      localStorage.setItem("tb.lang", lang);
      localStorage.setItem("tb.theme", dark ? "dark" : "light");
      localStorage.setItem("tb.mini", String(mini));
    } catch {}
  }, [ready, dark, mini, lang, page, t]);
  const link = (i: number, label = t.nav[i]) => {
    const Icon = icons[i];
    return (
      <a
        key={i}
        aria-current={page === i ? "page" : undefined}
        href={"#" + routes[i]}
        title={label}
        aria-label={label}
        onClick={() => setPopup(null)}
      >
        <Icon />
        <span>{label}</span>
      </a>
    );
  };
  const [savingPrefs, setSavingPrefs] = useState(false);
  async function preferences(language: "en" | "hi", night: boolean) {
    if (savingPrefs) return;
    setSavingPrefs(true);
    try {
      const res = await apiFetch("/api/auth/preferences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          language: language.toUpperCase(),
          theme: night ? "DARK" : "LIGHT",
        }),
      });
      if (!res.ok) throw Error();
      setLang(language);
      setDark(night);
      setNotice("");
    } catch {
      setNotice(
        lang === "hi" ? "सेटिंग सहेजी नहीं गई।" : "Could not save preferences.",
      );
    } finally {
      setSavingPrefs(false);
    }
  }
  const theme = dark ? t.light : t.dark;
  const languageOptions = (["en", "hi"] as const).map((l) => (
    <Button
      key={l}
      aria-pressed={lang === l}
      lang={l}
      onClick={() => {
        void preferences(l, dark);
        setPopup(null);
      }}
    >
      {l === "en" ? "English" : "हिन्दी"}
    </Button>
  ));
  const brand = (
    <a href="#dashboard" className="brand">
      <b>TB</b>
      <strong>TrapButi</strong>
    </a>
  );
  useEffect(() => {
    const timer = setTimeout(
      () => filter(page === 1 ? query : "", page === 1 ? index : 0),
      180,
    );
    return () => clearTimeout(timer);
  }, [page, query, index, filter]);
  const tr = (a: string, b: string) => (lang === "hi" ? b : a);
  const mb = (v: number) =>
    (v / 1e6).toLocaleString("en-IN", { maximumFractionDigits: 2 });
  const storage = (
    <>
      <progress
        value={counts.used}
        max={counts.capacity}
        aria-label={t.storage}
      />
      <small>
        {mb(counts.used)} / {mb(counts.capacity)} {t.used}
      </small>
      {page !== 5 && (
        <a className="all storageLink" href="#settings">
          {data.requests.some((r) => r.decision === "PENDING")
            ? tr("View pending request", "लंबित अनुरोध देखें")
            : tr("Request more storage", "अधिक स्टोरेज का अनुरोध करें")}
        </a>
      )}
    </>
  );
  const date = (v: string) =>
    new Date(v).toLocaleString(lang === "hi" ? "hi-IN" : "en-IN", {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
    });
  const missing = tr("Preview unavailable", "पूर्वावलोकन उपलब्ध नहीं");
  return (
    <div className={mini ? "shell mini" : "shell"}>
      <aside>
        {brand}
        <nav>{routes.slice(0, 6).map((_, i) => link(i))}</nav>
        <div className="usage">
          <p>
            <HardDrive />
            {t.storage}
          </p>
          {storage}
        </div>
      </aside>
      <div className="content">
        <header className="bar">
          <Button
            className="toggle"
            aria-label={mini ? t.expand : t.collapse}
            aria-expanded={!mini}
            onClick={() => setMini(!mini)}
          >
            <PanelLeft />
          </Button>
          {brand}
          <span className="workspace">{t.workspace}</span>
          <Button
            className="language"
            aria-label={t.language}
            onClick={() => setPopup("language")}
          >
            <Languages />
            <span>{lang === "en" ? "English" : "हिन्दी"}</span>
            <ChevronDown size={14} />
          </Button>
          <Button
            title={theme}
            aria-label={theme}
            disabled={savingPrefs}
            onClick={() => preferences(lang, !dark)}
          >
            {dark ? <Sun /> : <Moon />}
          </Button>
          <a className="avatar" href="#settings" aria-label={t.nav[5]}>
            {name.slice(0, 2).toUpperCase()}
          </a>
        </header>
        <main>
          <div className="title">
            <div>
              <small>
                <Flower2 />
                {user.company || name}
              </small>
              <h1>{t.nav[page]}</h1>
            </div>
            {page < 2 && (
              <a href="#upload" className="primary btn">
                <Upload />
                {t.add}
              </a>
            )}
          </div>
          {notice && (
            <p role="status" className="saved">
              {notice}
            </p>
          )}
          {page === 0 && (
            <div className="stats">
              {[Images, Users, Share2, Link2].map((Icon, i) => (
                <Card key={i}>
                  <i>
                    <Icon />
                  </i>
                  <div>
                    {t.stats[i]}
                    <strong>
                      {
                        [
                          counts.designs,
                          counts.traders,
                          week.designs,
                          counts.active,
                        ][i]
                      }
                    </strong>
                  </div>
                </Card>
              ))}
            </div>
          )}
          {page < 2 && (
            <>
              <div className="tool">
                {page === 0 ? (
                  <>
                    <h2>{t.recent}</h2>
                    <a className="all" href="#designs">
                      {t.all}
                      <ArrowRight />
                    </a>
                  </>
                ) : (
                  <label className="search">
                    <Search />
                    <input
                      type="search"
                      placeholder={t.search}
                      aria-label={t.search}
                      value={query}
                      onChange={(e) => {
                        setIndex(0);
                        setQuery(e.target.value);
                      }}
                    />
                  </label>
                )}
                <div className="segment">
                  {[LayoutGrid, List].map((Icon, i) => (
                    <Button
                      key={i}
                      aria-label={i ? t.list : t.gallery}
                      aria-pressed={list === !!i}
                      onClick={() => setList(!!i)}
                    >
                      <Icon />
                    </Button>
                  ))}
                </div>
              </div>
              <div className={list ? "gallery rows" : "gallery"}>
                {gallery.slice(0, page ? 12 : 4).map((s) => (
                  <button
                    className="card design"
                    key={s.id}
                    onClick={() => setPopup(s)}
                    aria-label={t.view + " " + s.id}
                  >
                    <Thumbnail design={s} missing={missing} />
                    <span>
                      <strong>{s.id}</strong>
                      <small>
                        <Share2 />
                        {s.shares} {t.share}
                      </small>
                    </span>
                  </button>
                ))}
              </div>
              {!gallery.length && (
                <section className="card empty">
                  <Images />
                  <h2>
                    {query
                      ? t.none
                      : tr("No designs yet", "अभी कोई डिज़ाइन नहीं है")}
                  </h2>
                  {query ? (
                    <Button
                      onClick={() => {
                        setQuery("");
                        setIndex(0);
                      }}
                    >
                      {t.reset}
                    </Button>
                  ) : (
                    <p>
                      {tr(
                        "Your most recent uploads will appear here.",
                        "आपके हाल में अपलोड किए गए डिज़ाइन यहाँ दिखेंगे।",
                      )}
                    </p>
                  )}
                </section>
              )}
              {page === 1 && (index > 0 || data.more) && (
                <div className="paging">
                  <Button disabled={!index} onClick={() => setIndex(index - 1)}>
                    {tr("Previous", "पिछला")}
                  </Button>
                  {index + 1}
                  <Button
                    disabled={!data.more}
                    onClick={() => setIndex(index + 1)}
                  >
                    {tr("Next", "अगला")}
                  </Button>
                </div>
              )}
            </>
          )}
          {page === 0 && (
            <div className="overview">
              <Card>
                <h2>{tr("Sharing this week", "इस सप्ताह की साझेदारी")}</h2>
                <small>
                  {tr("Since Monday · IST", "सोमवार से · भारतीय समय")}
                </small>
                <div className="numbers">
                  {[week.designs, week.events, week.today].map((v, i) => (
                    <div key={i}>
                      <b>{v}</b>
                      {
                        [
                          t.designs,
                          tr("Total shares", "कुल बार साझा"),
                          tr("Shares today", "आज साझा"),
                        ][i]
                      }
                    </div>
                  ))}
                </div>
                <a className="all" href="#history">
                  {tr("Weekly reports", "साप्ताहिक रिपोर्ट")}
                </a>
              </Card>
              <Card>
                <h2>{t.stats[3]}</h2>
                {links.length ? (
                  <>
                    <small>
                      {tr(
                        "Expiring soonest · IST",
                        "सबसे पहले समाप्त · भारतीय समय",
                      )}
                    </small>
                    {links.map((l, i) => (
                      <div className="expiry" key={i}>
                        <strong>{l.code}</strong>
                        <span>{date(l.expiresAt)}</span>
                        <small>
                          {l.downloads}/3 {tr("downloads", "डाउनलोड")}
                        </small>
                      </div>
                    ))}
                  </>
                ) : (
                  <p>{tr("No active links.", "कोई सक्रिय लिंक नहीं है।")}</p>
                )}
              </Card>
            </div>
          )}
          {(page === 0 || page === 5) && (
            <div className={page === 0 ? "compactStorage" : "profileStorage"}>
              <Card>
                <strong>{t.storage}</strong>
                {storage}
                {page === 5 && (
                  <Upgrade
                    requests={data.requests}
                    capacity={counts.capacity}
                    t={tr}
                    refresh={refresh}
                  />
                )}
              </Card>
            </div>
          )}
          {page === 2 && <Traders tr={tr} refresh={refresh} />}
          {page === 3 && (
            <>
              <WeeklyReports t={tr} />
              <HistoryPanel t={tr} />
            </>
          )}
          {page === 4 && <Trace t={tr} />}
          {page === 5 && (
            <Card>
              <Profile user={user} t={tr} refresh={refresh} />
              <Account hi={lang === "hi"} name={name} />
              <h2 className="line">{t.language}</h2>
              {languageOptions}
              <h2 className="line">{t.theme}</h2>
              {[t.light, t.dark].map((label, i) => (
                <Button
                  key={i}
                  aria-pressed={dark === !!i}
                  disabled={savingPrefs}
                  onClick={() => preferences(lang, !!i)}
                >
                  {label}
                </Button>
              ))}
            </Card>
          )}
          {page === 6 && (
            <UploadPanel
              t={tr}
              available={counts.capacity - counts.used}
              refresh={refresh}
            />
          )}
        </main>
      </div>
      <nav className="mobile">
        {link(0, t.home)}
        {link(1, t.designs)}
        {link(6)}
        {link(2)}
        <Button
          aria-expanded={popup === "more"}
          onClick={() => setPopup("more")}
        >
          <MoreHorizontal />
          {t.more}
        </Button>
      </nav>
      {popup && (
        <Dialog
          title={
            popup === "more"
              ? t.more
              : popup === "language"
                ? t.language
                : popup.id
          }
          close={t.close}
          onClose={() => {
            if (!sharingBusy) setPopup(null);
          }}
        >
          {popup === "more" ? (
            <nav>{[3, 4, 5].map((i) => link(i))}</nav>
          ) : popup === "language" ? (
            languageOptions
          ) : (
            <>
              <Thumbnail
                design={gallery.find((row) => row.id === popup.id) || popup}
                missing={missing}
              />
              <p>
                {date(popup.createdAt)} IST · {popup.shares} {t.share}
              </p>
              <Sharing
                designId={popup.uuid}
                t={tr}
                refresh={refresh}
                lock={lock}
              />
              <PhotoActions
                uuid={popup.uuid}
                id={popup.id}
                t={tr}
                done={(message) => {
                  setNotice(message);
                  setPopup(null);
                  setIndex(0);
                  setQuery("");
                  refresh();
                }}
              />
            </>
          )}
        </Dialog>
      )}
    </div>
  );
}

export default function Dashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [offline, setOffline] = useState(false);
  const [revision, reload] = useState(0);
  const [params, setParams] = useState("q=&page=0");
  const filter = useCallback(
    (q: string, page: number) =>
      setParams(new URLSearchParams({ q, page: String(page) }).toString()),
    [],
  );
  useEffect(() => {
    const controller = new AbortController();
    let running = false;
    async function check() {
      if (running) return;
      running = true;
      try {
        const response = await apiFetch("/api/dashboard?" + params, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (response.status === 401) {
          setData(null);
          location.replace("/login");
          return;
        }
        if (!response.ok) throw Error();
        const next = await response.json();
        if (!controller.signal.aborted) {
          setData(next);
          setOffline(false);
        }
      } catch {
        if (!controller.signal.aborted) setOffline(true);
      } finally {
        running = false;
      }
    }
    check();
    const timer = setInterval(check, 60000);
    window.addEventListener("focus", check);
    window.addEventListener("pageshow", check);
    return () => {
      controller.abort();
      clearInterval(timer);
      window.removeEventListener("focus", check);
      window.removeEventListener("pageshow", check);
    };
  }, [params, revision]);
  if (offline)
    return (
      <main role="alert">
        Dashboard unavailable. <a href="/dashboard">Retry / पुनः प्रयास करें</a>
      </main>
    );
  return data ? (
    <Workspace
      key={data.user.id}
      data={data}
      filter={filter}
      refresh={() => reload((n) => n + 1)}
    />
  ) : (
    <main aria-busy="true">TrapButi…</main>
  );
}
