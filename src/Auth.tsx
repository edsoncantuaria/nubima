import { useState, type FormEvent } from "react";
import { api, ApiError, type User } from "./api";
import { errorKey, LANGS, type Lang, type Translate } from "./i18n";
import { Field, Picker, Seal } from "./components";

export type AuthMode = "login" | "register" | "forgot" | "reset";

export function AuthPanel({ t, lang, onLang, mode, setMode, resetToken, onAuthed, notify }: {
  t: Translate; lang: Lang; onLang: (lang: Lang) => void;
  mode: AuthMode; setMode: (mode: AuthMode) => void; resetToken: string;
  onAuthed: (user: User) => void; notify: (text: string, kind?: "ok" | "error") => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "register") {
        const { user } = await api.register(name, email, password);
        onAuthed(user);
      } else if (mode === "login") {
        const { user } = await api.login(email, password);
        onAuthed(user);
      } else if (mode === "forgot") {
        await api.forgot(email);
        notify(t("resetSent"));
        setMode("login");
      } else {
        await api.reset(resetToken, password);
        notify(t("noteSaved"));
        setMode("login");
      }
    } catch (err) {
      notify(t(errorKey(err instanceof ApiError ? err.code : "generic")), "error");
    } finally {
      setBusy(false);
    }
  }

  const title = mode === "register" ? t("createTitle")
    : mode === "forgot" ? t("forgotPassword")
    : mode === "reset" ? t("resetTitle")
    : t("welcomeBack");

  return (
    <div className="auth-page">
      <div className="landing-spine" aria-hidden="true" />
      <header className="landing-top">
        <span className="brand"><Seal label="DZ" small /><strong>Dozra</strong></span>
        <Picker compact label={t("language")} value={lang}
          options={LANGS.map((l) => ({ value: l.id, label: l.label }))}
          onChange={(v) => onLang(v as Lang)} />
      </header>
      <main className="auth-main">
        <form className="auth-card" onSubmit={submit}>
          <Seal label="DZ" />
          <h1>{title}</h1>
          {mode === "register" && (
            <Field label={t("myName")}>
              <input value={name} onChange={(e) => setName(e.target.value)}
                autoComplete="name" required />
            </Field>
          )}
          {mode !== "reset" && (
            <Field label={t("myEmail")}>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)}
                autoComplete="email" required />
            </Field>
          )}
          {mode !== "forgot" && (
            <Field label={mode === "reset" ? t("newPassword") : t("myPassword")}
              hint={mode === "register" || mode === "reset" ? t("passwordHint") : undefined}>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)}
                autoComplete={mode === "login" ? "current-password" : "new-password"} required />
            </Field>
          )}
          <button type="submit" className="btn btn-seal btn-large" disabled={busy}>
            {mode === "register" ? t("createAccount")
              : mode === "forgot" ? t("sendReset")
              : mode === "reset" ? t("saveNewPassword")
              : t("enterShelf")}
          </button>
          <div className="auth-links">
            {mode === "login" && (
              <>
                <button type="button" className="link-btn" onClick={() => setMode("forgot")}>
                  {t("forgotPassword")}
                </button>
                <button type="button" className="link-btn" onClick={() => setMode("register")}>
                  {t("noAccount")}
                </button>
              </>
            )}
            {mode === "register" && (
              <button type="button" className="link-btn" onClick={() => setMode("login")}>
                {t("haveAccount")}
              </button>
            )}
            {(mode === "forgot" || mode === "reset") && (
              <button type="button" className="link-btn" onClick={() => setMode("login")}>
                {t("backToLogin")}
              </button>
            )}
          </div>
        </form>
      </main>
    </div>
  );
}
