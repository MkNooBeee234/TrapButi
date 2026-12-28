"use client";
import { apiFetch } from "../../components/api-client";
import { useState } from "react";
import { ScanSearch } from "lucide-react";
import { Button, Card } from "../../components/ui";
import "./trace.css";
type Match = {
  designCode: string;
  shopName: string;
  traderNumber: string;
  method: string;
  createdAt: string;
  trackingId: string;
};
export function Trace({ t }: { t: (en: string, hi: string) => string }) {
  const [file, setFile] = useState<File>();
  const [result, setResult] = useState<Match>();
  const [state, setState] = useState("");
  const busy = state === "busy";
  async function check() {
    if (!file || busy) return;
    setResult(undefined);
    if (file.size > 256 * 1024 * 1024) return setState("large");
    setState("busy");
    try {
      const r = await apiFetch("/api/sharing/trace", {
        method: "POST",
        headers: { "Content-Type": "image/png" },
        body: file,
      });
      if (!r.ok)
        return setState(
          r.status === 503
            ? "busyServer"
            : r.status === 413
              ? "large"
              : r.status === 400
                ? "invalid"
                : r.status === 429
                  ? "limit"
                  : r.status === 401
                    ? "login"
                    : "error",
        );
      const { match } = await r.json();
      setResult(match);
      setState(match ? "found" : "none");
    } catch {
      setState("error");
    }
  }
  const messages: Record<string, string> = {
    busyServer: t(
      "Tracing is busy. Try again shortly.",
      "जाँच व्यस्त है। थोड़ी देर बाद फिर कोशिश करें।",
    ),
    large: t("Choose a PNG up to 256 MiB.", "256 MiB तक की PNG चुनें।"),
    invalid: t("Choose a valid PNG file.", "सही PNG फ़ाइल चुनें।"),
    limit: t(
      "Please wait a minute and try again.",
      "एक मिनट बाद फिर कोशिश करें।",
    ),
    login: t("Sign in again to trace a copy.", "फिर से साइन इन करें।"),
    error: t(
      "Could not check this file. Try again.",
      "फ़ाइल की जाँच नहीं हो सकी। फिर कोशिश करें।",
    ),
    none: t(
      "No matching copy in your sharing history. Editing, compression or screenshots can remove the ID.",
      "आपके इतिहास में कोई मेल नहीं मिला। बदलाव, कम्प्रेशन या स्क्रीनशॉट से आईडी हट सकती है।",
    ),
  };
  return (
    <div className="traceBox">
      <Card>
        <h2>
          <ScanSearch aria-hidden="true" />
          {t("Check a shared copy", "साझा की गई कॉपी जाँचें")}
        </h2>
        <p>
          {t(
            "Choose the PNG as received. We check its hidden ID without saving the uploaded file.",
            "मिली हुई PNG चुनें। हम फ़ाइल सहेजे बिना उसकी छिपी आईडी जाँचते हैं।",
          )}
        </p>
        <label>
          PNG · 256 MiB {t("maximum", "अधिकतम")}
          <input
            disabled={busy}
            type="file"
            accept=".png,image/png"
            onChange={(e) => {
              setFile(e.target.files?.[0]);
              setResult(undefined);
              setState("");
            }}
          />
        </label>
        <Button className="primary" disabled={!file || busy} onClick={check}>
          {busy ? t("Checking…", "जाँच जारी है…") : t("Trace image", "चित्र जाँचें")}
        </Button>
        <div role="status">
          {messages[state] && <p>{messages[state]}</p>}
          {result && (
            <>
              <h2>{t("Matching share", "मेल खाता रिकॉर्ड")}</h2>
              <dl>
                {[
                  [t("Design", "डिज़ाइन"), result.designCode],
                  [t("Company / Shop", "कंपनी / दुकान"), result.shopName],
                  [t("Trader number", "व्यापारी नंबर"), result.traderNumber],
                  [
                    t("Shared via", "माध्यम"),
                    result.method === "LINK"
                      ? t("Private link", "निजी लिंक")
                      : "PNG",
                  ],
                  [
                    t("Shared on", "साझा करने का समय"),
                    new Date(result.createdAt).toLocaleString(
                      t("en-IN", "hi-IN"),
                      { timeZone: "Asia/Kolkata" },
                    ) + " IST",
                  ],
                  [t("Tracking ID", "ट्रैकिंग आईडी"), result.trackingId],
                ].map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
              <p>
                {t(
                  "The ID identifies a shared copy. It can be copied or altered and cannot prove who forwarded the image.",
                  "आईडी एक साझा कॉपी पहचानती है। इसे कॉपी या बदला जा सकता है। इससे यह साबित नहीं होता कि चित्र किसने आगे भेजा।",
                )}
              </p>
            </>
          )}
        </div>
      </Card>
    </div>
  );
}
