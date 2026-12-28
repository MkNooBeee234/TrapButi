"use client";
import { apiFetch } from "../../components/api-client";
import { useState, type FormEvent } from "react";
import { Field, Button } from "../../components/ui";
type Person = {
  fullName: string;
  company: string | null;
  email: string;
  whatsapp: string;
};
export function Profile({
  user,
  t,
  refresh,
}: {
  user: Person;
  t: (en: string, hi: string) => string;
  refresh: () => void;
}) {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>, password = false) {
    event.preventDefault();
    if (busy) return;
    const data = Object.fromEntries(new FormData(event.currentTarget));
    setMessage("");
    setError("");
    if (
      password &&
      (data.password !== data.confirm || data.password === data.current)
    ) {
      setError(
        t(
          "Choose a different password and confirm it exactly.",
          "नया पासवर्ड अलग रखें और दोनों बार एक जैसा भरें।",
        ),
      );
      return;
    }
    setBusy(true);
    try {
      const res = await apiFetch(
        "/api/auth/" + (password ? "password" : "profile"),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        },
      );
      if (res.status === 401) {
        location.replace("/login");
        return;
      }
      if (!res.ok) {
        const msg =
          res.status === 429
            ? t(
                "Please wait a minute and try again.",
                "एक मिनट बाद फिर कोशिश करें।",
              )
            : res.status === 403
              ? t("Check your current password.", "वर्तमान पासवर्ड जाँचें।")
              : res.status === 400
                ? t(
                    "Check your name and WhatsApp number.",
                    "नाम और WhatsApp नंबर जाँचें।",
                  )
                : t(
                    "Could not save. Try again.",
                    "बदलाव सहेजे नहीं गए। फिर कोशिश करें।",
                  );
        if (password) setError(msg);
        else setMessage(msg);
        return;
      }
      if (password) {
        location.replace("/login");
        return;
      }
      setMessage(t("Profile saved.", "प्रोफ़ाइल सहेजी गई।"));
      refresh();
    } catch {
      (password ? setError : setMessage)(
        t("Connection failed. Try again.", "कनेक्शन विफल। फिर कोशिश करें।"),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="designerProfile">
      <h2>{t("Designer profile", "डिज़ाइनर प्रोफ़ाइल")}</h2>
      <form onSubmit={(e) => submit(e)}>
        <Field
          name="fullName"
          label={t("Full name", "पूरा नाम")}
          autoComplete="name"
          required
          maxLength={150}
          defaultValue={user.fullName}
        />
        <Field
          name="company"
          label={t("Company / Shop", "कंपनी / दुकान")}
          maxLength={150}
          defaultValue={user.company || ""}
        />
        <Field
          name="whatsapp"
          label={t("WhatsApp number", "WhatsApp नंबर")}
          type="tel"
          autoComplete="tel"
          maxLength={30}
          required
          defaultValue={user.whatsapp}
        />
        <Field
          label={t("Sign-in email (read only)", "लॉगिन ईमेल (केवल पढ़ें)")}
          type="email"
          readOnly
          value={user.email}
        />
        <Button type="submit" className="primary" disabled={busy}>
          {t("Save profile", "प्रोफ़ाइल सहेजें")}
        </Button>
        <span role="status">{message}</span>
      </form>
      <details>
        <summary>{t("Change password", "पासवर्ड बदलें")}</summary>
        <p>
          {t(
            "Use 12–128 characters. You’ll need to sign in again on all devices.",
            "12–128 अक्षर रखें। सभी डिवाइस पर फिर से लॉगिन करना होगा।",
          )}
        </p>
        <form onSubmit={(e) => submit(e, true)}>
          <input type="hidden" autoComplete="username" value={user.email} />
          {["current", "password", "confirm"].map((name, i) => (
            <Field
              key={name}
              name={name}
              type="password"
              autoComplete={i ? "new-password" : "current-password"}
              required
              minLength={i ? 12 : 1}
              maxLength={128}
              label={
                [
                  t("Current password", "वर्तमान पासवर्ड"),
                  t("New password", "नया पासवर्ड"),
                  t("Confirm new password", "नए पासवर्ड की पुष्टि"),
                ][i]
              }
            />
          ))}
          <Button type="submit" disabled={busy} className="primary">
            {t("Update password", "पासवर्ड अपडेट करें")}
          </Button>
          <span role="alert">{error}</span>
        </form>
      </details>
    </section>
  );
}
