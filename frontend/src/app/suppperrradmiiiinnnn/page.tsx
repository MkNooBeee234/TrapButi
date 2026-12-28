"use client";
import { apiFetch } from "../../components/api-client";
import { useState, useEffect, type FormEvent } from "react";
import { ShieldCheck, RefreshCw, Plus, LogOut, Search } from "lucide-react";
import { Field, Dialog, Button } from "../../components/ui";
import "./panel.css";
import { Overview, nearLimit, ratio, istDay } from "./overview";
export type Designer = {
  createdAt: string;
  id: string;
  fullName: string;
  company: string | null;
  email: string;
  whatsapp: string;
  status: string;
  purgeAt: string | null;
  used: string;
  limitBytes: string;
  requests: { createdAt: string; id: string; mb: number }[];
};
type Edit = {
  action: string;
  person?: Designer;
  request?: string;
  mb?: number;
};
const states = [
  "ALL",
  "PENDING",
  "ACTIVE",
  "SUSPENDED",
  "REJECTED",
  "DELETED",
  "REQUESTS",
];
export default function Panel() {
  const [hi, setHi] = useState(false),
    [people, setPeople] = useState<Designer[] | null>(null),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(""),
    [error, setError] = useState(""),
    [edit, setEdit] = useState<Edit | null>(null),
    [page, setPage] = useState(0),
    [sort, setSort] = useState("new"),
    [tab, setTab] = useState("ALL"),
    [query, setQuery] = useState("");
  const t = (en: string, hindi: string) => (hi ? hindi : en);
  const labels: Record<string, string> = {
    ALL: t("All", "सभी"),
    PENDING: t("Pending", "लंबित"),
    ACTIVE: t("Active", "सक्रिय"),
    SUSPENDED: t("Suspended", "निलंबित"),
    REJECTED: t("Rejected", "अस्वीकृत"),
    DELETED: t("Deleted", "हटाए गए"),
    REQUESTS: t("Storage requests", "स्टोरेज अनुरोध"),
    approve: t("Approve", "मंज़ूर करें"),
    reject: t("Reject", "अस्वीकार करें"),
    delete: t("Delete", "हटाएँ"),
    restore: t("Restore", "बहाल करें"),
    suspend: t("Suspend", "निलंबित करें"),
    reactivate: t("Reactivate", "सक्रिय करें"),
    quota: t("Edit limit", "सीमा बदलें"),
    grant: t("Approve storage", "स्टोरेज मंज़ूर करें"),
    decline: t("Decline storage", "अनुरोध अस्वीकार करें"),
    create: t("Add designer", "डिज़ाइनर जोड़ें"),
  };
  const fail = t(
    "Request failed. Check the details and try again.",
    "अनुरोध विफल। जानकारी जाँचें और पुनः प्रयास करें।",
  );
  async function call(action: string, data?: object) {
    const response = await apiFetch("/api/admin/" + action, {
      method: data ? "POST" : "GET",
      headers: { "Content-Type": "application/json" },
      body: data ? JSON.stringify(data) : undefined,
      cache: "no-store",
    });
    if (response.status === 401) {
      setPeople(null);
      setEdit(null);
      setNotice("");
      if (action === "accounts") return null;
    }
    if (!response.ok)
      throw Error(
        response.status === 429
          ? t("Please wait a minute.", "एक मिनट प्रतीक्षा करें।")
          : response.status === 503
            ? t("Administrator setup is incomplete.", "व्यवस्थापक सेटअप अधूरा है।")
            : response.status === 409
              ? t(
                  "Check the account status, email or storage limit.",
                  "स्थिति, ईमेल या स्टोरेज सीमा जाँचें।",
                )
              : fail,
      );
    return response.json();
  }
  async function run(action = "accounts", data?: object) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (action !== "accounts") await call(action, data);
      if (action === "logout") {
        setPeople(null);
        return;
      }
      setEdit(null);
      setPeople(await call("accounts"));
      if (action === "manage")
        setNotice(
          edit?.action === "create"
            ? t(
                "Created. Ask the designer to use Forgot password to set up access.",
                "खाता बना। डिज़ाइनर को पासवर्ड भूल गए विकल्प से पासवर्ड बनाने को कहें।",
              )
            : t("Changes saved.", "बदलाव सहेजे गए।"),
        );
    } catch (e) {
      setError(e instanceof Error ? e.message : fail);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    try {
      setHi(localStorage.getItem("tb.lang") === "hi");
      document.documentElement.dataset.theme =
        localStorage.getItem("tb.theme") || "light";
    } catch {}
    void run();
  }, []);
  useEffect(() => {
    document.documentElement.lang = hi ? "hi" : "en";
  }, [hi]);
  useEffect(() => {
    if (!people) return;
    let live = true;
    const check = async () => {
      try {
        const next = await call("accounts");
        if (live) setPeople(next);
      } catch {
        setPeople(null);
        setEdit(null);
      }
    };
    const timer = setInterval(check, 60000);
    window.addEventListener("focus", check);
    return () => {
      live = false;
      clearInterval(timer);
      window.removeEventListener("focus", check);
    };
  }, [people]);
  const brand = (
    <div className="brand">
      <b>TB</b>
      <strong>TrapButi</strong>
    </div>
  );
  const language = (
    <Button onClick={() => setHi(!hi)}>{t("हिन्दी", "English")}</Button>
  );
  const errors = error && <p role="alert">{error}</p>;
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    if (edit)
      void run("manage", {
        ...data,
        id: edit.person?.id,
        action: edit.action,
        request: edit.request,
      });
    else void run("login", data);
  }
  if (!people)
    return (
      <main className="authpage">
        <section className="card">
          <header>
            {brand}
            {language}
          </header>
          <h1>{t("Admin sign in", "व्यवस्थापक लॉग इन")}</h1>
          <form className="authform" onSubmit={submit}>
            <Field
              label={t("Email", "ईमेल")}
              name="email"
              type="email"
              autoComplete="username"
              required
            />
            <Field
              label={t("Password", "पासवर्ड")}
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />
            <Field
              label={t("Google Authenticator code", "Google Authenticator कोड")}
              name="code"
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              autoComplete="one-time-code"
              required
            />
            {errors}
            <Button disabled={busy} className="primary" type="submit">
              <ShieldCheck />
              {t("Sign in", "लॉग इन")}
            </Button>
          </form>
        </section>
      </main>
    );
  const matches = (d: Designer, s: string) =>
    s === "ALL" ||
    d.status === s ||
    (s === "NEAR" && nearLimit(d)) ||
    (s.startsWith("day") &&
      istDay(Date.parse(d.createdAt)) === Number(s.slice(3))) ||
    (s === "REQUESTS" && d.status !== "DELETED" && d.requests.length > 0);
  const shown = people.filter(
    (d) =>
      matches(d, tab) &&
      [d.fullName, d.company, d.email, d.whatsapp]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const date = (stamp: string) =>
    new Date(stamp).toLocaleDateString(hi ? "hi-IN" : "en-IN", {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  const stamp = (d: Designer) =>
    Date.parse((tab === "REQUESTS" && d.requests[0]?.createdAt) || d.createdAt);
  shown.sort((a, b) =>
    sort === "usage"
      ? ratio(b) - ratio(a)
      : sort === "old"
        ? stamp(a) - stamp(b)
        : stamp(b) - stamp(a),
  );
  function select(filter: string) {
    setPage(0);
    setQuery("");
    setTab(filter);
    setSort(
      filter === "NEAR"
        ? "usage"
        : ["PENDING", "REQUESTS"].includes(filter)
          ? "old"
          : "new",
    );
  }
  const pages = Math.ceil(shown.length / 20);
  const current = Math.max(0, Math.min(page, pages - 1));
  function action(
    action: string,
    person?: Designer,
    request?: string,
    mb?: number,
  ) {
    return (
      <Button
        key={action}
        disabled={busy}
        className={
          ["create", "approve", "grant"].includes(action) ? "primary" : ""
        }
        onClick={() => {
          setEdit({ action, person, request, mb });
          setError("");
          setNotice("");
        }}
      >
        {action === "create" && <Plus />}
        {labels[action]}
      </Button>
    );
  }
  return (
    <main className="manager">
      <header>
        {brand}
        {language}
        <Button disabled={busy} onClick={() => run("logout", {})}>
          <LogOut />
          {t("Sign out", "लॉग आउट")}
        </Button>
      </header>
      <div className="title">
        <h1>{t("Designer accounts", "डिज़ाइनर खाते")}</h1>
        {action("create")}
      </div>
      <Overview people={people} t={t} select={select} tab={tab} />
      <div className="filters">
        {states.map((s) => (
          <Button key={s} aria-pressed={tab === s} onClick={() => select(s)}>
            {labels[s]} · {people.filter((d) => matches(d, s)).length}
          </Button>
        ))}
      </div>
      <div className="filters">
        <select
          aria-label={t("Sort accounts", "खातों का क्रम")}
          value={sort}
          onChange={(e) => {
            setPage(0);
            setSort(e.target.value);
          }}
        >
          <option value="new">{t("Newest first", "नवीनतम पहले")}</option>
          <option value="old">{t("Oldest first", "सबसे पुराने पहले")}</option>
          <option value="usage">
            {t("Highest usage %", "सबसे अधिक उपयोग %")}
          </option>
        </select>
        <label className="search">
          <Search />
          <input
            type="search"
            aria-label={t("Find designer", "डिज़ाइनर खोजें")}
            placeholder={t("Find designer", "डिज़ाइनर खोजें")}
            value={query}
            onChange={(e) => {
              setPage(0);
              setQuery(e.target.value);
            }}
          />
        </label>
        <Button
          aria-label={t("Refresh", "रीफ़्रेश")}
          disabled={busy}
          onClick={() => run()}
        >
          <RefreshCw />
        </Button>
      </div>
      <div className="trendHead">
        <b>
          {tab === "NEAR"
            ? t("Active at ≥90% storage", "90% या अधिक स्टोरेज वाले सक्रिय खाते")
            : tab.startsWith("day")
              ? date(new Date(Number(tab.slice(3)) * 86400000).toISOString())
              : labels[tab]}{" "}
          · {shown.length}
        </b>
        {(tab !== "ALL" || query) && (
          <Button onClick={() => select("ALL")}>
            {t("Clear filters", "फ़िल्टर हटाएँ")}
          </Button>
        )}
      </div>
      <p role="status">{notice}</p>
      {!edit && errors}
      {!shown.length && (
        <p className="card">
          {t("No matching accounts.", "कोई खाता नहीं मिला।")}
        </p>
      )}
      {shown.slice(current * 20, current * 20 + 20).map((d) => (
        <article className="card" key={d.id}>
          <div>
            <small>
              {labels[d.status]} · {t("Joined", "पंजीकरण")} {date(d.createdAt)}
            </small>
            <h2>{d.fullName}</h2>
            <p>{d.company}</p>
            <p>{d.email}</p>
            <p>{d.whatsapp}</p>
          </div>
          <div>
            {(Number(d.used) / 1e6).toLocaleString()} /{" "}
            {Number(d.limitBytes) / 1e6} MB
            <progress
              aria-label={d.fullName + " MB"}
              max={Number(d.limitBytes)}
              value={Number(d.used)}
            />
            {d.purgeAt ? (
              <p>
                {t("Restore before", "बहाली की समय सीमा")}{" "}
                {new Date(d.purgeAt).toLocaleString(hi ? "hi-IN" : "en-IN", {
                  timeZone: "Asia/Kolkata",
                })}{" "}
                IST
              </p>
            ) : (
              <div>{action("quota", d)}</div>
            )}
          </div>
          <div className="actions">
            {d.status === "PENDING" && (
              <>
                {action("approve", d)}
                {action("reject", d)}
              </>
            )}
            {d.status === "ACTIVE" && action("suspend", d)}
            {d.status === "SUSPENDED" && action("reactivate", d)}
            {d.status === "DELETED"
              ? Date.parse(d.purgeAt!) > Date.now()
                ? action("restore", d)
                : labels.DELETED
              : action("delete", d)}
          </div>
          {d.status !== "DELETED" &&
            d.requests.map((r) => (
              <div key={r.id} className="request">
                {date(r.createdAt)} · {r.mb} MB {action("grant", d, r.id, r.mb)}
                {action("decline", d, r.id, r.mb)}
              </div>
            ))}
        </article>
      ))}
      {pages > 1 && (
        <nav className="filters" aria-label={t("Account pages", "खातों के पन्ने")}>
          <Button disabled={!current} onClick={() => setPage(current - 1)}>
            {t("Previous", "पिछला")}
          </Button>
          <span>
            {current + 1} / {pages}
          </span>
          <Button
            disabled={current + 1 === pages}
            onClick={() => setPage(current + 1)}
          >
            {t("Next", "अगला")}
          </Button>
        </nav>
      )}
      {edit && (
        <Dialog
          title={labels[edit.action]}
          close={t("Close", "बंद करें")}
          onClose={() => {
            if (!busy) {
              setEdit(null);
              setError("");
            }
          }}
        >
          <form className="authform" onSubmit={submit}>
            {edit.person && <strong>{edit.person.email}</strong>}
            {edit.mb && <p>{edit.mb} MB</p>}
            {edit.action === "create" && (
              <>
                <Field
                  label={t("Full name", "पूरा नाम")}
                  name="fullName"
                  required
                />
                <Field
                  label={t("Email", "ईमेल")}
                  type="email"
                  name="email"
                  required
                />
                <Field
                  label={t("WhatsApp number", "व्हाट्सऐप नंबर")}
                  name="whatsapp"
                  required
                />
                <Field
                  label={t("Shop name (optional)", "दुकान (वैकल्पिक)")}
                  name="company"
                />
                <p>
                  {t(
                    "Creates an approved account. The designer sets a password by email.",
                    "स्वीकृत खाता बनेगा। डिज़ाइनर ईमेल से पासवर्ड बनाएगा।",
                  )}
                </p>
              </>
            )}
            {edit.action === "delete" && (
              <p>
                {t(
                  "Access stops immediately. You can restore this account for 30 days.",
                  "पहुँच तुरंत बंद होगी। 30 दिन तक खाता बहाल कर सकेंगे।",
                )}
              </p>
            )}
            {edit.action === "quota" && (
              <Field
                label={t("Total limit (MB)", "कुल सीमा (MB)")}
                type="number"
                min={Math.max(1, Math.ceil(Number(edit.person!.used) / 1e6))}
                name="mb"
                defaultValue={Number(edit.person!.limitBytes) / 1e6}
                required
              />
            )}
            {errors}
            <Button disabled={busy} type="submit" className="primary">
              {t("Confirm", "पुष्टि करें")}
            </Button>
          </form>
        </Dialog>
      )}
    </main>
  );
}
