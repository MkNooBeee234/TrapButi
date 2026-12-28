"use client";
import { apiFetch } from "../../components/api-client";
import { useEffect, useState, useRef } from "react";
import { Camera, Images, Trash2, Pencil, Upload, X, Check } from "lucide-react";
import { Button, Field } from "../../components/ui";
type Translate = (en: string, hi: string) => string;
type Item = { file: File; src: string; code?: string; error?: string };
const limit = 25 * 1024 * 1024;
async function request(action: string, t: Translate, body?: FormData | object) {
  const file = body instanceof FormData;
  const res = await apiFetch("/api/designs/" + action, {
    method: body ? "POST" : "GET",
    headers: body && !file ? { "Content-Type": "application/json" } : {},
    body: file ? body : JSON.stringify(body),
    cache: "no-store",
  });
  if (res.status === 401) location.replace("/login");
  const result = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 413)
      throw Error(t("Maximum 25 MiB per photo.", "हर फ़ोटो की सीमा 25 MiB है।"));
    if (result.message === "quota")
      throw Error(t("Not enough storage.", "स्टोरेज पर्याप्त नहीं है।"));
    if (result.message === "format")
      throw Error(
        t(
          "Choose a valid JPG, PNG or WebP photo.",
          "मान्य JPG, PNG या WebP फ़ोटो चुनें।",
        ),
      );
    if (result.message === "duplicate")
      throw Error(
        t("This ID is already used or reserved.", "यह आईडी पहले से उपयोग में है।"),
      );
    if (result.message === "code")
      throw Error(
        t(
          "Start with a letter or digit. Use letters, digits, spaces, dots, hyphens or underscores.",
          "अक्षर या अंक से शुरू करें। अक्षर, अंक, स्पेस, बिंदु, हाइफ़न या अंडरस्कोर इस्तेमाल करें।",
        ),
      );
    if (result.message === "setup")
      throw Error(
        t("Photo storage is not configured.", "फ़ोटो स्टोरेज कॉन्फ़िगर नहीं है।"),
      );
    throw Error(
      t(
        "Request failed. Check the gallery before retrying.",
        "अनुरोध विफल। फिर प्रयास करने से पहले गैलरी देखें।",
      ),
    );
  }
  return result;
}
export function UploadPanel({
  t,
  available,
  refresh,
}: {
  t: Translate;
  available: number;
  refresh: () => void;
}) {
  const [items, setItems] = useState<Item[]>([]),
    [active, setActive] = useState(-1);
  const gallery = useRef<HTMLInputElement>(null),
    camera = useRef<HTMLInputElement>(null);
  const urls = useRef(new Set<string>());
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    const set = urls.current;
    return () => {
      alive.current = false;
      set.forEach((x) => URL.revokeObjectURL(x));
    };
  }, []);
  const busy = active >= 0;
  function add(files: FileList | null) {
    if (!files || busy) return;
    const added = Array.from(files).map((file) => {
      const src = URL.createObjectURL(file);
      urls.current.add(src);
      return { file, src };
    });
    setItems((old) => [...old, ...added]);
  }
  const pending = items.filter((i) => !i.code);
  const bytes = pending.reduce((sum, i) => sum + i.file.size, 0);
  async function upload() {
    for (let i = 0; i < items.length && alive.current; i++) {
      const item = items[i];
      if (item.code) continue;
      setActive(i);
      const form = new FormData();
      form.append("photo", item.file);
      let update: Partial<Item>;
      try {
        if (item.file.size > limit)
          throw Error(t("Maximum 25 MiB.", "अधिकतम 25 MiB।"));
        const { code } = await request("upload", t, form);
        update = { code, error: undefined };
      } catch (e) {
        update = { error: (e as Error).message };
      }
      setItems((old) =>
        old.map((it, n) => (i === n ? { ...it, ...update } : it)),
      );
    }
    setActive(-1);
    refresh();
  }
  return (
    <section className="card uploader">
      <div
        className="picker"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          add(e.dataTransfer.files);
        }}
      >
        <Images />
        <h2>{t("Choose photos or drop them here", "फ़ोटो चुनें या यहाँ छोड़ें")}</h2>
        <p>
          {t(
            "One Design ID per photo. Originals stay private.",
            "हर फ़ोटो की अलग डिज़ाइन आईडी। मूल फ़ोटो निजी रहेंगी।",
          )}
        </p>
        <small>JPG · PNG · WebP · 25 MiB · 60 MP</small>
        <div className="photoActions">
          <input
            hidden
            multiple
            type="file"
            ref={gallery}
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              add(e.target.files);
              e.target.value = "";
            }}
          />
          <input
            hidden
            type="file"
            capture="environment"
            accept="image/*"
            ref={camera}
            onChange={(e) => {
              add(e.target.files);
              e.target.value = "";
            }}
          />
          <Button
            className="primary"
            disabled={busy}
            onClick={() => gallery.current?.click()}
          >
            <Images />
            {t("Choose photos", "फ़ोटो चुनें")}
          </Button>
          <Button disabled={busy} onClick={() => camera.current?.click()}>
            <Camera />
            {t("Take photo", "फ़ोटो खींचें")}
          </Button>
        </div>
      </div>
      <div className="photoActions">
        <small>
          {(bytes / 1e6).toFixed(2)} MB · {(available / 1e6).toFixed(2)} MB{" "}
          {t("available", "उपलब्ध")}
        </small>
        {items.some((i) => i.code) && (
          <a className="all" href="#designs">
            {t("View designs", "डिज़ाइन देखें")}
          </a>
        )}
        {!!pending.length && (
          <Button
            disabled={busy || !available}
            className="primary"
            onClick={upload}
          >
            <Upload />
            {busy ? t("Uploading…", "अपलोड हो रहा है…") : t("Upload", "अपलोड")} (
            {pending.length})
          </Button>
        )}
      </div>
      {bytes > available && (
        <p role="alert">
          {t(
            "Some photos will not fit. Only files that fit will be saved.",
            "जितनी जगह उपलब्ध है उतनी ही फ़ोटो सहेजी जाएँगी।",
          )}
        </p>
      )}
      {busy && (
        <p>
          {t(
            "Stay on this page until all uploads finish.",
            "सभी फ़ोटो अपलोड होने तक इस पेज पर रहें।",
          )}
        </p>
      )}
      <div aria-live="polite">
        {items.map((item, i) => (
          <div className="queued" key={item.src}>
            <img src={item.src} loading="lazy" alt="" />
            <div>
              {item.file.name}
              <small>{(item.file.size / 1e6).toFixed(2)} MB</small>
              {item.error && <p role="alert">{item.error}</p>}
            </div>
            {item.code ? (
              <strong>
                <Check />
                {item.code}
              </strong>
            ) : active === i ? (
              "…"
            ) : (
              <Button
                disabled={busy}
                aria-label={t("Remove", "हटाएँ") + " " + item.file.name}
                onClick={() => {
                  urls.current.delete(item.src);
                  URL.revokeObjectURL(item.src);
                  setItems((old) => old.filter((x) => x !== item));
                }}
              >
                <X />
              </Button>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
export function PhotoActions({
  uuid,
  id,
  t,
  done,
}: {
  uuid: string;
  id: string;
  t: Translate;
  done: (message: string) => void;
}) {
  const [mode, setMode] = useState(""),
    [code, setCode] = useState(id),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [src, setSrc] = useState("");
  async function run(action: string) {
    setBusy(true);
    setError("");
    try {
      const result = await request(
        action === "original" ? uuid : action,
        t,
        action === "original" ? undefined : { uuid, code },
      );
      if (action === "original") {
        setSrc(result.url);
        setMode("original");
      } else
        done(
          action === "rename"
            ? t("Saved as ", "नई आईडी ") + result.code
            : result.cleanupPending
              ? t(
                  "Removed. Storage cleanup pending.",
                  "हटा दिया गया। स्टोरेज की सफ़ाई लंबित है।",
                )
              : t("Photo deleted.", "फ़ोटो हटा दी गई।"),
        );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="editor">
      {mode === "original" && (
        <img
          className="originalPhoto"
          referrerPolicy="no-referrer"
          src={src}
          alt={id}
          onError={() =>
            setError(t("Original unavailable.", "मूल फ़ोटो उपलब्ध नहीं है।"))
          }
        />
      )}
      {mode === "rename" && (
        <Field
          label={t("Design ID", "डिज़ाइन आईडी")}
          maxLength={40}
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
      )}
      {mode === "delete" && (
        <p>
          {t(
            "Permanently delete this original and thumbnail? Shared copies, history and tracking records will be kept.",
            "मूल फ़ोटो और थंबनेल स्थायी रूप से हटाएँ? साझा प्रतियाँ, इतिहास और ट्रैकिंग रिकॉर्ड सुरक्षित रहेंगे।",
          )}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="photoActions">
        {mode ? (
          <>
            {mode !== "original" && (
              <Button
                className="primary"
                disabled={busy || !code.trim()}
                onClick={() => run(mode)}
              >
                {mode === "delete"
                  ? t("Confirm deletion", "हटाने की पुष्टि करें")
                  : t("Save", "सहेजें")}
              </Button>
            )}
            <Button
              disabled={busy}
              onClick={() => {
                setMode("");
                setCode(id);
                setError("");
              }}
            >
              {t("Back", "वापस")}
            </Button>
          </>
        ) : (
          <>
            <Button disabled={busy} onClick={() => run("original")}>
              {t("View original", "मूल फ़ोटो")}
            </Button>
            <Button disabled={busy} onClick={() => setMode("rename")}>
              <Pencil />
              {t("Edit ID", "आईडी बदलें")}
            </Button>
            <Button disabled={busy} onClick={() => setMode("delete")}>
              <Trash2 />
              {t("Delete", "हटाएँ")}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
