"use client";
import { apiFetch } from "../../../components/api-client";
import { useParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Download, LockKeyhole } from "lucide-react";
import { Button, Field } from "../../../components/ui";
export default function PrivateDownload() {
  const { token } = useParams<{ token: string }>();
  const [hi, language] = useState(false),
    [status, set] = useState("idle");
  const t = (en: string, hindi: string) => (hi ? hindi : en);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (status === "busy") return;
    const form = e.currentTarget;
    set("busy");
    try {
      const res = await apiFetch("/api/sharing/redeem", {
        method: "POST",
        referrerPolicy: "no-referrer",
        credentials: "omit",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          password: new FormData(form).get("password"),
        }),
      });
      if (!res.ok) {
        set(
          res.status === 429
            ? "wait"
            : res.status === 404
              ? "invalid"
              : "error",
        );
        return;
      }
      const href = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = href;
      a.download = "TrapButi-design.png";
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(href), 60000);
      form.reset();
      set("done");
    } catch {
      set("error");
    }
  }
  return (
    <main lang={hi ? "hi" : "en"} className="authpage">
      <section className="card">
        <header>
          <div className="brand">
            <b>TB</b>
            <strong>TrapButi</strong>
          </div>
          <Button onClick={() => language(!hi)}>{t("हिन्दी", "English")}</Button>
        </header>
        <h1>{t("Private design", "निजी डिज़ाइन")}</h1>
        <p>
          {t(
            "Use the password your designer sent you. This link allows three downloads in 24 hours.",
            "डिज़ाइनर से मिला पासवर्ड दर्ज करें। लिंक से 24 घंटे में तीन बार डाउनलोड कर सकते हैं।",
          )}
        </p>
        <form className="authform" onSubmit={submit}>
          <Field
            name="password"
            type="password"
            required
            maxLength={128}
            autoComplete="off"
            label={t("Link password", "लिंक पासवर्ड")}
          />
          <Button
            type="submit"
            className="primary"
            disabled={status === "busy"}
          >
            <Download />
            {status === "busy" ? "…" : t("Download PNG", "PNG डाउनलोड करें")}
          </Button>
          <p role="status">
            {status === "done"
              ? t("Download started.", "डाउनलोड शुरू हुआ।")
              : status === "invalid"
                ? t(
                    "Incorrect password or link no longer available.",
                    "पासवर्ड गलत है या लिंक अब उपलब्ध नहीं है।",
                  )
                : status === "wait"
                  ? t("Please wait a minute.", "एक मिनट प्रतीक्षा करें।")
                  : status === "error"
                    ? t(
                        "Download failed. Contact your designer.",
                        "डाउनलोड विफल। डिज़ाइनर से संपर्क करें।",
                      )
                    : null}
          </p>
        </form>
        <small>
          <LockKeyhole />
          {t("No account required", "खाते की आवश्यकता नहीं है")}
        </small>
      </section>
    </main>
  );
}
