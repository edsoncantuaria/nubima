import { useState, type FormEvent } from "react";
import { api, ApiError } from "./api";
import { Logo } from "./Brand";
import { LanguagePicker } from "./LanguagePicker";
import { Button, TextInput } from "./ui/Inputs";
import { useToast } from "./ui/Toast";
import { errorKey, useI18n } from "./i18n";
import type { User } from "./api";

export type AuthMode = "login" | "register" | "forgot" | "reset";

export function Auth({ mode, setMode, resetToken, onAuthed, onBack }: {
  mode: AuthMode; setMode: (m: AuthMode) => void; resetToken: string;
  onAuthed: (u: User) => void | Promise<void>; onBack: () => void;
}) {
  const { t } = useI18n();
  const notify = useToast();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const titles = {
    login: [t("loginTitle"), t("loginText"), t("loginCta")],
    register: [t("registerTitle"), t("registerText"), t("registerCta")],
    forgot: [t("forgotTitle"), t("forgotText"), t("forgotCta")],
    reset: [t("resetTitle"), "", t("resetCta")],
  } as const;
  const [title, text, cta] = titles[mode];

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (mode === "login") await onAuthed((await api.login(email, password)).user);
      else if (mode === "register") await onAuthed((await api.register(name, email, password)).user);
      else if (mode === "forgot") {
        await api.forgot(email);
        notify({ text: t("forgotSent") });
        setMode("login");
      } else {
        await api.reset(resetToken, password);
        history.replaceState(null, "", location.pathname);
        notify({ text: t("resetDone") });
        setPassword("");
        setMode("login");
      }
    } catch (err) {
      setError(t(errorKey(err instanceof ApiError ? err.code : "network-error")));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth">
      <aside className="auth-side">
        <button type="button" className="logo-button" onClick={onBack} aria-label="Nubima"><Logo onDark /></button>
        <p className="auth-aside-text">{t("authAside")}</p>
      </aside>
      <main className="auth-main" id="main">
        <div className="auth-top"><LanguagePicker /></div>
        <form className="auth-form" onSubmit={submit} noValidate>
          <h1 className="serif auth-title">{title}</h1>
          {text && <p className="muted">{text}</p>}
          {mode === "register" && (
            <TextInput label={t("authName")} value={name} autoComplete="name" onChange={(e) => setName(e.target.value)} />
          )}
          {mode !== "reset" && (
            <TextInput label={t("authEmail")} type="email" value={email} autoComplete="email"
              onChange={(e) => setEmail(e.target.value)} />
          )}
          {mode !== "forgot" && (
            <TextInput label={mode === "reset" ? t("authNewPassword") : t("authPassword")} type="password"
              value={password} autoComplete={mode === "login" ? "current-password" : "new-password"}
              hint={mode === "login" ? undefined : t("authPasswordHint")} onChange={(e) => setPassword(e.target.value)} />
          )}
          {error && <p className="form-error" role="alert">{error}</p>}
          <Button variant="primary" type="submit" busy={busy}>{cta}</Button>
          <div className="auth-links">
            {mode === "login" && <>
              <button type="button" className="link" onClick={() => setMode("register")}>{t("toRegister")}</button>
              <button type="button" className="link" onClick={() => setMode("forgot")}>{t("forgotLink")}</button>
            </>}
            {mode === "register" && <button type="button" className="link" onClick={() => setMode("login")}>{t("toLogin")}</button>}
            {(mode === "forgot" || mode === "reset") && <button type="button" className="link" onClick={() => setMode("login")}>{t("toLoginShort")}</button>}
          </div>
        </form>
      </main>
    </div>
  );
}
