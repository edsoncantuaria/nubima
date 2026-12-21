import { useState } from "react";
import { Building2, Download, FileJson, Printer } from "lucide-react";
import { api, ApiError } from "../api";
import { Logo } from "../Brand";
import { LanguagePicker } from "../LanguagePicker";
import { Avatar, Button, FileButton, TextInput } from "../ui/Inputs";
import { useToast } from "../ui/Toast";
import { errorKey, useI18n } from "../i18n";
import { useWorkspace } from "../workspace";
import { PageHead } from "./Common";
import { ReportModal } from "./Report";

export function OfficeView({ setup = false }: { setup?: boolean }) {
  const { t } = useI18n();
  const notify = useToast();
  const { company, setCompany, user } = useWorkspace();
  const [name, setName] = useState(company?.name ?? "");
  const [document, setDocument] = useState(company?.document ?? "");
  const [logo, setLogo] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [removeLogo, setRemoveLogo] = useState(false);
  const [nameError, setNameError] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState(false);
  const [version, setVersion] = useState(0);
  const current = company?.hasLogo && !removeLogo ? `/api/companies/${company.id}/logo?v=${version}` : null;
  const shown = preview ?? current;

  const pickLogo = (file: File) => {
    if (file.size > 2 * 1024 * 1024 || !file.type.startsWith("image/")) { setError(t("error.logo-invalid")); return; }
    setError("");
    if (preview) URL.revokeObjectURL(preview);
    setLogo(file);
    setPreview(URL.createObjectURL(file));
    setRemoveLogo(false);
  };

  const submit = async () => {
    setError("");
    if (name.trim().length < 2) { setNameError(t("error.company-name-required")); return; }
    setNameError("");
    setBusy(true);
    try {
      const form = new FormData();
      form.set("name", name.trim());
      form.set("document", document.trim());
      if (logo) form.set("logo", logo);
      if (removeLogo && !logo) form.set("removeLogo", "1");
      const { company: saved } = company ? await api.updateCompany(company.id, form) : await api.createCompany(form);
      setCompany(saved);
      setLogo(null);
      setPreview(null);
      setRemoveLogo(false);
      setVersion((v) => v + 1);
      notify({ text: t("officeSaved") });
    } catch (e) {
      setError(t(errorKey(e instanceof ApiError ? e.code : "network-error")));
    } finally {
      setBusy(false);
    }
  };

  const form = (
    <div className="form-stack office-form">
      {error && <p className="form-error" role="alert">{error}</p>}
      <TextInput label={t("officeName")} value={name} maxLength={160} onChange={(e) => setName(e.target.value)} error={nameError} />
      <TextInput label={t("officeDocument")} value={document} maxLength={30} className="mono" onChange={(e) => setDocument(e.target.value)} />
      <div className="photo-row">
        <Avatar name={name || "?"} src={shown} size={64} />
        <div className="photo-actions">
          <span className="field-label">{t("officeLogo")}</span>
          <div className="row-gap">
            <FileButton label={shown ? t("logoChange") : t("logoChoose")} onFile={pickLogo} />
            {shown && <Button variant="ghost" onClick={() => { setLogo(null); setPreview(null); setRemoveLogo(true); }}>{t("logoRemove")}</Button>}
          </div>
          <p className="field-hint">{t("photoHint")}</p>
        </div>
      </div>
      <div><Button variant="primary" busy={busy} onClick={() => void submit()}>
        {busy ? t("saving") : company ? t("saveOffice") : t("createOffice")}</Button></div>
    </div>
  );

  if (setup) {
    return (
      <div className="setup">
        <header className="setup-head"><Logo /><LanguagePicker /></header>
        <main className="setup-main" id="main">
          <h1 className="serif page-title">{t("setupTitle")}</h1>
          <p className="muted">{t("setupText")}</p>
          {form}
        </main>
      </div>
    );
  }

  return (
    <section className="page page-narrow" aria-labelledby="page-title">
      <PageHead title={t("officeTitle")} id="page-title" />
      <div className="panel">{form}</div>
      <div className="panel">
        <h2 className="panel-title"><Building2 size={18} aria-hidden="true" />{t("dataTitle")}</h2>
        <p className="muted">{t("dataText")}</p>
        <div className="row-gap wrap">
          <a className="btn btn-quiet" href="/api/cases/export.csv" download><Download size={16} aria-hidden="true" /><span>{t("exportCsv")}</span></a>
          <a className="btn btn-quiet" href="/api/account/export.json" download><FileJson size={16} aria-hidden="true" /><span>{t("exportBackup")}</span></a>
          <Button icon={<Printer size={16} aria-hidden="true" />} onClick={() => setReport(true)}>{t("printReport")}</Button>
        </div>
      </div>
      <div className="panel">
        <h2 className="panel-title">{t("accountTitle")}</h2>
        <p className="muted mono">{user.email}</p>
      </div>
      {report && <ReportModal onClose={() => setReport(false)} />}
    </section>
  );
}
