"use client";
import { apiFetch } from "./api-client";
import { useEffect, useState, type FormEvent } from "react";
import { Button, Field } from "./ui";

export async function api(action: string, body?: object) {
  const response = await apiFetch("/api/auth/" + action, {
    cache: "no-store",
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  return {
    ...(await response.json()),
    status: response.status,
    success: response.ok,
  };
}
function useSubmit(hi: boolean) {
  const [busy, setBusy] = useState(false),
    [note, setNote] = useState("");
  async function send(
    action: string,
    data: Record<string, string>,
    done: (pending: boolean) => void,
  ) {
    setBusy(true);
    setNote("");
    try {
      const result = await api(action, data);
      if (result.success) done(result.pending);
      else if (result.status === 429)
        setNote(
          hi ? "कुछ देर बाद कोशिश करें।" : "Too many requests. Try again shortly.",
        );
      else if (action === "login")
        setNote(
          hi
            ? "लॉगिन नहीं हुआ। ईमेल और पासवर्ड जाँचें।"
            : "Unable to sign in. Check your details and account status.",
        );
      else if (action === "reset")
        setNote(
          hi ? "कोड गलत है या समाप्त हो गया है।" : "Invalid or expired code.",
        );
      else
        setNote(
          hi
            ? "जानकारी जाँचें और फिर कोशिश करें।"
            : "Request failed. Check your details and try again.",
        );
    } catch {
      setNote(hi ? "सेवा उपलब्ध नहीं है।" : "Service unavailable. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return { busy, note, setNote, send };
}
export function Account({ hi, name }: { hi: boolean; name: string }) {
  const { send, busy, note, setNote } = useSubmit(hi);
  return (
    <>
      <h2>{name}</h2>
      <form
        className="authform"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          send(
            "invite",
            { email: String(new FormData(form).get("email")) },
            () => {
              form.reset();
              setNote(hi ? "आमंत्रण भेजा गया।" : "Invitation sent.");
            },
          );
        }}
      >
        <Field
          label={hi ? "डिज़ाइनर का ईमेल" : "Designer email"}
          name="email"
          type="email"
          required
        />
        <Button disabled={busy} type="submit" className="primary">
          {hi ? "आमंत्रण भेजें" : "Send invitation"}
        </Button>
        <Button
          disabled={busy}
          onClick={() => send("logout", {}, () => location.replace("/login"))}
        >
          {hi ? "लॉग आउट" : "Sign out"}
        </Button>
        <p role="status">{note}</p>
      </form>
    </>
  );
}
export function Auth({ initial }: { initial: string }) {
  const [hi, setHi] = useState(false),
    [mode, setMode] = useState(initial),
    [email, setEmail] = useState(""),
    [invite, setInvite] = useState("");
  const { send, busy, note, setNote } = useSubmit(hi);
  const t = (en: string, hindi: string) => (hi ? hindi : en);
  const register = mode === "register",
    login = mode === "login",
    pending = mode === "pending-approval",
    reset = mode === "reset",
    forgot = mode === "forgot-password";
  useEffect(() => {
    try {
      setHi(localStorage.getItem("tb.lang") === "hi");
      document.documentElement.dataset.theme =
        localStorage.getItem("tb.theme") || "light";
    } catch {}
    if (initial === "register")
      setInvite(
        new URLSearchParams(location.hash.slice(1)).get("invite") || "",
      );
  }, [initial]);
  useEffect(() => {
    document.documentElement.lang = hi ? "hi" : "en";
  }, [hi]);
  const title = register
    ? t("Create account", "खाता बनाएँ")
    : pending
      ? t("Approval pending", "मंज़ूरी बाकी है")
      : login
        ? t("Sign in", "लॉग इन")
        : reset
          ? t("Reset password", "पासवर्ड बदलें")
          : t("Forgot password", "पासवर्ड भूल गए");
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<
      string,
      string
    >;
    if ((register || reset) && data.password !== data.confirm)
      return setNote(t("Passwords do not match.", "पासवर्ड मेल नहीं खाते।"));
    send(forgot ? "forgot" : mode, { ...data, email, invite }, (waiting) => {
      if (forgot) setMode("reset");
      else if (reset) setMode("done");
      else location.replace(waiting ? "/pending-approval" : "/dashboard");
    });
  }
  return (
    <main className="authpage">
      <section className="card">
        <header>
          <div className="brand">
            <b>TB</b>
            <strong>TrapButi</strong>
          </div>
          <Button
            onClick={() => {
              setHi(!hi);
              setNote("");
              try {
                localStorage.setItem("tb.lang", hi ? "en" : "hi");
              } catch {}
            }}
          >
            {t("हिन्दी", "English")}
          </Button>
        </header>
        <h1>
          {mode === "done" ? t("Password updated", "पासवर्ड बदल गया") : title}
        </h1>
        {pending ? (
          <p>
            {t(
              "New registrations need admin approval. Sign in after approval.",
              "नए खाते के लिए व्यवस्थापक की मंज़ूरी आवश्यक है। मंज़ूरी के बाद लॉग इन करें।",
            )}
          </p>
        ) : (
          mode !== "done" && (
            <form key={mode} className="authform" onSubmit={submit}>
              {register && invite && (
                <p>
                  {t(
                    "Use the email that received the invitation.",
                    "आमंत्रण वाले ईमेल का उपयोग करें।",
                  )}
                </p>
              )}
              {register && (
                <Field
                  label={t("Full name", "पूरा नाम")}
                  name="fullName"
                  autoComplete="name"
                  maxLength={150}
                  required
                />
              )}
              <Field
                label={t("Email", "ईमेल")}
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                name="email"
                readOnly={reset}
                required
              />
              {register && (
                <>
                  <Field
                    label={t("WhatsApp number", "व्हाट्सऐप नंबर")}
                    name="whatsapp"
                    type="tel"
                    autoComplete="tel"
                    placeholder="+91"
                    required
                  />
                  <Field
                    label={t(
                      "Company / shop (optional)",
                      "कंपनी / दुकान (वैकल्पिक)",
                    )}
                    name="company"
                    maxLength={150}
                  />
                </>
              )}
              {reset && (
                <>
                  <p>
                    {t(
                      "If this account is active, check your inbox for a code valid for 5 minutes.",
                      "यदि खाता सक्रिय है, तो ईमेल पर भेजा कोड देखें। यह 5 मिनट तक मान्य है।",
                    )}
                  </p>
                  <Field
                    label={t("6-digit code", "6 अंकों का कोड")}
                    name="code"
                    autoComplete="one-time-code"
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    required
                  />
                </>
              )}
              {!forgot && (
                <Field
                  label={
                    login
                      ? t("Password", "पासवर्ड")
                      : t(
                          "Password (12–128 characters)",
                          "पासवर्ड (12–128 अक्षर)",
                        )
                  }
                  name="password"
                  type="password"
                  autoComplete={login ? "current-password" : "new-password"}
                  minLength={login ? 1 : 12}
                  maxLength={128}
                  required
                />
              )}
              {(register || reset) && (
                <Field
                  label={t("Confirm password", "पासवर्ड की पुष्टि")}
                  name="confirm"
                  type="password"
                  autoComplete="new-password"
                  required
                />
              )}
              {note && <p role="alert">{note}</p>}
              <Button type="submit" className="primary" disabled={busy}>
                {busy ? "…" : forgot ? t("Send code", "कोड भेजें") : title}
              </Button>
              {reset && (
                <a href="/forgot-password">
                  {t(
                    "Request another code after 60 seconds",
                    "60 सेकंड बाद नया कोड माँगें",
                  )}
                </a>
              )}
            </form>
          )
        )}
        <footer>
          {login ? (
            <>
              <a href="/register">{t("Create account", "खाता बनाएँ")}</a>
              <a href="/forgot-password">
                {t("Forgot password?", "पासवर्ड भूल गए?")}
              </a>
            </>
          ) : (
            <a href="/login">{t("Sign in", "लॉग इन")}</a>
          )}
        </footer>
      </section>
    </main>
  );
}
