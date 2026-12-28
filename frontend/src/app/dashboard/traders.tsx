"use client";
import { apiFetch } from "../../components/api-client";
import { useEffect, useState, type FormEvent } from "react";
import {
  Archive,
  ArchiveRestore,
  Plus,
  Search,
  Pencil,
  Store,
} from "lucide-react";
import { Button, Dialog, Field } from "../../components/ui";
import "./traders.css";

type Trader = {
  id: string;
  shopName: string;
  number: string;
  archivedAt: string | null;
};
type Directory = {
  active: number;
  archived: number;
  total: number;
  items: Trader[];
};
type Action = "create" | "edit" | "archive" | "restore";
type Props = {
  tr: (english: string, hindi: string) => string;
  refresh: () => void;
};

export function Traders({ tr, refresh }: Props) {
  const [archived, setArchived] = useState(false),
    [query, setQuery] = useState(""),
    [page, setPage] = useState(0);
  const [directory, setDirectory] = useState<Directory>(),
    [loading, setLoading] = useState(true),
    [revision, reload] = useState(0);
  const [modal, setModal] = useState<{
    action: Action;
    person?: Trader;
  } | null>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState<Action | null>(null);
  const labels = {
    create: tr("Add trader", "व्यापारी जोड़ें"),
    edit: tr("Edit", "संपादित करें"),
    archive: tr("Archive", "संग्रहित करें"),
    restore: tr("Restore", "बहाल करें"),
  };
  const messages = {
    create: tr("Trader added.", "व्यापारी जोड़ा गया।"),
    edit: tr("Trader updated.", "जानकारी बदल दी गई।"),
    archive: tr("Trader moved to Archived.", "व्यापारी संग्रहित किया गया।"),
    restore: tr("Trader restored to Active.", "व्यापारी फिर से सक्रिय है।"),
  };
  const shop = tr("Company / Shop name", "कंपनी / दुकान का नाम"),
    number = tr("Trader number", "व्यापारी का मोबाइल नंबर");
  const search = tr("Search by shop or number", "दुकान या नंबर से खोजें");
  const retry = tr("Could not load traders.", "व्यापारी सूची नहीं मिली।");
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setFailed(false);
    const timer = setTimeout(
      async () => {
        try {
          const params = new URLSearchParams({
            q: query,
            archived: String(archived),
            page: String(page),
          });
          const res = await apiFetch("/api/traders?" + params, {
            cache: "no-store",
            signal: controller.signal,
          });
          if (res.status === 401) {
            location.replace("/login");
            return;
          }
          if (!res.ok) throw Error();
          const data: Directory = await res.json();
          if (controller.signal.aborted) return;
          if (page && !data.items.length) {
            setPage(0);
            return;
          }
          setDirectory(data);
        } catch {
          if (!controller.signal.aborted) setFailed(true);
        } finally {
          if (!controller.signal.aborted) setLoading(false);
        }
      },
      query ? 200 : 0,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [page, query, archived, revision]);
  function open(action: Action, person?: Trader) {
    setError("");
    setNotice(null);
    setModal({ action, person });
  }
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!modal || busy) return;
    const { action, person } = modal;
    const body = {
      ...Object.fromEntries(new FormData(e.currentTarget)),
      action,
    };
    setBusy(true);
    setError("");
    try {
      const res = await apiFetch(
        "/api/traders" + (person ? "?id=" + person.id : ""),
        {
          method: person ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      if (res.status === 401) {
        location.replace("/login");
        return;
      }
      if (res.status === 409)
        return setError(
          tr(
            "This number is already saved. Check Active and Archived traders.",
            "यह नंबर पहले से सहेजा गया है। सक्रिय और संग्रहित व्यापारी देखें।",
          ),
        );
      if (res.status === 400)
        return setError(
          tr(
            "Enter a shop name and a valid mobile number. Use the country code for numbers outside India.",
            "दुकान का नाम और सही मोबाइल नंबर दर्ज करें। भारत के बाहर का नंबर देश कोड सहित लिखें।",
          ),
        );
      if (!res.ok) throw Error();
      setModal(null);
      setNotice(action);
      if (action === "create" || action === "edit") {
        setQuery("");
        setPage(0);
        setArchived(false);
      }
      reload((n) => n + 1);
      refresh();
    } catch {
      setError(
        tr(
          "Unable to save. Refresh the list and try again.",
          "बदलाव सहेजे नहीं गए। सूची दोबारा लोड करें।",
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  const editing = modal?.action === "create" || modal?.action === "edit";
  return (
    <section className="directory">
      <div className="traderTools">
        <label className="search">
          <Search />
          <input
            type="search"
            maxLength={150}
            aria-label={search}
            placeholder={search}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
              setNotice(null);
            }}
          />
        </label>
        <Button className="primary" onClick={() => open("create")}>
          <Plus />
          {labels.create}
        </Button>
      </div>
      <div className="traderTabs">
        {[false, true].map((flag) => (
          <Button
            key={String(flag)}
            aria-pressed={archived === flag}
            onClick={() => {
              setArchived(flag);
              setPage(0);
              setNotice(null);
            }}
          >
            {flag ? tr("Archived", "संग्रहित") : tr("Active", "सक्रिय")}{" "}
            <span>{flag ? directory?.archived : directory?.active}</span>
          </Button>
        ))}
      </div>
      {notice && (
        <p className="saved" role="status">
          {messages[notice]}
        </p>
      )}
      <div className="card contacts" aria-busy={loading}>
        {failed ? (
          <p role="alert">
            {retry}{" "}
            <Button onClick={() => reload((n) => n + 1)}>
              {tr("Retry", "पुनः प्रयास करें")}
            </Button>
          </p>
        ) : loading ? (
          <p className="empty">{tr("Loading…", "लोड हो रहा है…")}</p>
        ) : directory?.items.length ? (
          <>
            <div className="contact headings">
              <span>{shop}</span>
              <span>{number}</span>
              <span>{tr("Actions", "कार्रवाई")}</span>
            </div>
            {directory.items.map((person) => (
              <article className="contact" key={person.id}>
                <strong>
                  <i>
                    <Store />
                  </i>
                  {person.shopName}
                </strong>
                <span dir="ltr">{person.number}</span>
                <div>
                  {archived ? (
                    <Button onClick={() => open("restore", person)}>
                      <ArchiveRestore />
                      {labels.restore}
                    </Button>
                  ) : (
                    <>
                      <Button onClick={() => open("edit", person)}>
                        <Pencil />
                        {labels.edit}
                      </Button>
                      <Button onClick={() => open("archive", person)}>
                        <Archive />
                        {labels.archive}
                      </Button>
                    </>
                  )}
                </div>
              </article>
            ))}
          </>
        ) : (
          <div className="empty">
            <Store />
            <h2>
              {query
                ? tr("No matches", "कोई परिणाम नहीं")
                : archived
                  ? tr("No archived traders", "कोई संग्रहित व्यापारी नहीं है")
                  : tr("No traders yet", "अभी कोई व्यापारी नहीं है")}
            </h2>
            {query ? (
              <Button onClick={() => setQuery("")}>
                {tr("Clear search", "खोज साफ़ करें")}
              </Button>
            ) : (
              <p>
                {archived
                  ? tr(
                      "Archived contacts can be restored here.",
                      "यहाँ से संग्रहित व्यापारी बहाल कर सकते हैं।",
                    )
                  : tr(
                      "Add your first trader to this private list.",
                      "अपनी निजी सूची में पहला व्यापारी जोड़ें।",
                    )}
              </p>
            )}
          </div>
        )}
      </div>
      {directory && directory.total > 20 && (
        <div className="paging">
          <Button disabled={!page || loading} onClick={() => setPage(page - 1)}>
            {tr("Previous", "पिछला")}
          </Button>
          {page + 1} / {Math.ceil(directory.total / 20)}
          <Button
            disabled={loading || (page + 1) * 20 >= directory.total}
            onClick={() => setPage(page + 1)}
          >
            {tr("Next", "अगला")}
          </Button>
        </div>
      )}
      {modal && (
        <Dialog
          title={
            modal.action === "edit"
              ? tr("Edit trader", "व्यापारी का विवरण बदलें")
              : labels[modal.action]
          }
          close={tr("Close", "बंद करें")}
          onClose={() => {
            if (!busy) setModal(null);
          }}
        >
          <form className="authform" onSubmit={save}>
            {editing ? (
              <>
                <Field
                  label={number}
                  name="number"
                  type="tel"
                  required
                  maxLength={40}
                  defaultValue={modal.person?.number}
                  placeholder="+91"
                  autoComplete="off"
                />
                <Field
                  label={shop}
                  name="shopName"
                  required
                  maxLength={150}
                  defaultValue={modal.person?.shopName}
                  autoComplete="off"
                />
              </>
            ) : (
              <>
                <strong>
                  {modal.person?.shopName} · {modal.person?.number}
                </strong>
                <p>
                  {modal.action === "archive"
                    ? tr(
                        "Remove this trader from the active list? Sharing history and tracking records will be preserved.",
                        "सक्रिय सूची से हटाएँ? साझा करने का इतिहास और ट्रैकिंग रिकॉर्ड सुरक्षित रहेंगे।",
                      )
                    : tr(
                        "Return this trader to your active list?",
                        "इस व्यापारी को सक्रिय सूची में वापस लाएँ?",
                      )}
                </p>
              </>
            )}
            {error && <p role="alert">{error}</p>}
            <Button disabled={busy} type="submit" className="primary">
              {busy
                ? "…"
                : editing
                  ? tr("Save trader", "व्यापारी सहेजें")
                  : tr("Confirm", "पुष्टि करें")}
            </Button>
          </form>
        </Dialog>
      )}
    </section>
  );
}
