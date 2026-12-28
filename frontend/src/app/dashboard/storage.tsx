"use client";
import { apiFetch } from "../../components/api-client";
import { useState } from "react";
import { Button, Field } from "../../components/ui";
export type StorageRequest = {
  mb: number;
  decision: "APPROVED" | "PENDING" | "REJECTED";
  createdAt: string;
  decidedAt: string | null;
};
export function Upgrade({
  requests,
  capacity,
  t,
  refresh,
}: {
  requests: StorageRequest[];
  capacity: number;
  t: (en: string, hi: string) => string;
  refresh: () => void;
}) {
  const [state, set] = useState("");
  const min = Math.floor(capacity / 1e6) + 1;
  const pending = requests.some((r) => r.decision === "PENDING");
  const labels = {
    APPROVED: t("Approved", "मंज़ूर"),
    PENDING: t("Pending review", "समीक्षा के लिए लंबित"),
    REJECTED: t("Declined", "अस्वीकृत"),
  };
  return (
    <section className="upgrade">
      <h2>{t("Request more storage", "अधिक स्टोरेज का अनुरोध करें")}</h2>
      <p>
        {t(
          "Your current limit stays in place until the administrator approves your request.",
          "व्यवस्थापक की मंज़ूरी तक आपकी मौजूदा सीमा लागू रहेगी।",
        )}
      </p>
      {!pending && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (state === "busy") return;
            const mb = Number(new FormData(e.currentTarget).get("mb"));
            set("busy");
            try {
              const res = await apiFetch("/api/dashboard", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ mb }),
              });
              if (res.status === 401) {
                location.replace("/login");
                return;
              }
              set(res.ok ? "" : res.status === 409 ? "changed" : "error");
              refresh();
            } catch {
              set("error");
            }
          }}
        >
          <Field
            type="number"
            name="mb"
            label={t("New total limit (MB)", "नई कुल सीमा (MB)")}
            required
            min={min}
            step={1}
            max={9007199254}
            placeholder={t("At least ", "कम से कम ") + min}
          />
          <Button type="submit" disabled={state === "busy"} className="primary">
            {state === "busy"
              ? t("Sending…", "भेज रहे हैं…")
              : t("Send request", "अनुरोध भेजें")}
          </Button>
        </form>
      )}
      <div role="status">
        {!pending && state === "changed"
          ? t(
              "Check your updated limit and try again.",
              "अपनी नई सीमा देखकर फिर कोशिश करें।",
            )
          : state === "error"
            ? t(
                "Could not confirm. Refresh before retrying.",
                "पुष्टि नहीं हुई। फिर कोशिश से पहले पेज रीफ़्रेश करें।",
              )
            : null}
      </div>
      {requests.length > 0 && (
        <>
          <h3>{t("Recent requests", "हाल के अनुरोध")}</h3>
          {requests.map((r) => (
            <div className="requestRow" key={r.createdAt}>
              <div>
                <b>{r.mb.toLocaleString("en-IN")} MB</b>
                <small>
                  {new Date(r.createdAt).toLocaleDateString(
                    t("en-IN", "hi-IN"),
                    {
                      timeZone: "Asia/Kolkata",
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    },
                  )}
                </small>
              </div>
              <strong>{labels[r.decision]}</strong>
            </div>
          ))}
        </>
      )}
    </section>
  );
}
