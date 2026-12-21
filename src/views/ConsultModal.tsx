import { useMemo, useState } from "react";
import { UserPlus } from "lucide-react";
import { api, ApiError } from "../api";
import type { CaseSnapshot } from "../../shared/core";
import { diagnoseCnj, formatCnj, onlyDigits, parseCnj, tribunalFor } from "../../shared/core";
import { Avatar, Button, TextInput } from "../ui/Inputs";
import { Combobox } from "../ui/Combobox";
import { Modal } from "../ui/Modal";
import { useToast } from "../ui/Toast";
import { formatDate } from "../format";
import { errorKey, useI18n } from "../i18n";
import { useWorkspace } from "../workspace";
import { ClientDrawer, clientPhotoUrl } from "./ClientDrawer";

export function ConsultModal({ onClose, onTracked }: { onClose: () => void; onTracked: (id: number) => void }) {
  const { t, locale } = useI18n();
  const notify = useToast();
  const { clients, reload, config, go, billing } = useWorkspace();
  const [numero, setNumero] = useState("");
  const [touched, setTouched] = useState(false);
  const [snapshot, setSnapshot] = useState<CaseSnapshot | null>(null);
  const [clientId, setClientId] = useState("");
  const [error, setError] = useState("");
  const [limit, setLimit] = useState(false);
  const [looking, setLooking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [newClient, setNewClient] = useState(false);

  const digits = onlyDigits(numero);
  const diagnosis = digits.length === 0 ? null : diagnoseCnj(numero);
  const court = useMemo(() => {
    const p = parseCnj(numero);
    return p ? tribunalFor(p.segment, p.tribunalCode)?.nome ?? "" : "";
  }, [numero]);
  const hint = digits.length > 0 && diagnosis === null ? t("cnjOk", { court })
    : diagnosis === "incomplete" && touched ? t("cnjIncomplete", { n: 20 - digits.length }) : undefined;
  const invalid = diagnosis === "check-digit" ? t("cnjCheck") : diagnosis === "tribunal" ? t("cnjTribunal") : undefined;
  const clientOptions = [{ value: "", label: t("clientNone") },
    ...clients.map((c) => ({ value: String(c.id), label: c.name, hint: c.contact }))];
  const selectedClient = clients.find((c) => String(c.id) === clientId);

  const lookup = async () => {
    setTouched(true);
    setError("");
    if (diagnosis !== null) return;
    setLooking(true);
    try {
      setSnapshot((await api.searchCase(digits)).case);
    } catch (e) {
      setSnapshot(null);
      setError(t(errorKey(e instanceof ApiError ? e.code : "network-error")));
    } finally {
      setLooking(false);
    }
  };

  const track = async () => {
    setSaving(true);
    setError("");
    setLimit(false);
    try {
      const r = await api.saveCase(digits, clientId ? Number(clientId) : null);
      await reload("cases", "clients", "billing", "alerts");
      notify({ text: r.alreadySaved ? t("alreadyTracked") : t("trackedToast") });
      onTracked(r.case.id);
      onClose();
    } catch (e) {
      const code = e instanceof ApiError ? e.code : "network-error";
      if (code === "plan-limit") setLimit(true);
      else setError(t(errorKey(code)));
    } finally {
      setSaving(false);
    }
  };

  const edit = (v: string) => { setNumero(formatCnj(v)); setSnapshot(null); setError(""); setLimit(false); };
  const plan = billing?.caseLimit ?? 0;

  return (
    <Modal title={t("consultTitle")} onClose={onClose} wide
      footer={snapshot
        ? <>
            <Button onClick={() => setSnapshot(null)}>{t("back")}</Button>
            <Button variant="primary" busy={saving} onClick={() => void track()}>{saving ? t("tracking") : t("trackCase")}</Button>
          </>
        : <>
            <Button onClick={onClose}>{t("cancel")}</Button>
            <Button variant="primary" busy={looking} onClick={() => void lookup()}>{looking ? t("looking") : t("lookup")}</Button>
          </>}>
      <div className="form-stack">
        {!config.datajudConfigured && <p className="notice" role="note">{t("datajudOff")}</p>}
        {error && <p className="form-error" role="alert">{error}</p>}
        {limit && (
          <div className="notice notice-warn" role="alert">
            <strong>{t("limitReachedTitle")}</strong>
            <span>{t("limitReachedText", { n: plan })}</span>
            <Button onClick={() => { onClose(); go("billing"); }}>{t("limitReachedCta")}</Button>
          </div>
        )}
        {!snapshot ? (
          <form onSubmit={(e) => { e.preventDefault(); void lookup(); }}>
            <TextInput label={t("cnjLabel")} value={numero} className="mono cnj-input" inputMode="numeric" data-autofocus
              placeholder={t("cnjPlaceholder")} hint={hint} error={invalid} autoComplete="off"
              onChange={(e) => edit(e.target.value)} onBlur={() => setTouched(true)} />
          </form>
        ) : (
          <>
            <div className="cover-mini">
              <p className="eyebrow">{snapshot.tribunalNome}</p>
              <h3 className="cnj serif">{snapshot.numeroFormatado}</h3>
              <dl className="cover-grid">
                <div><dt>{t("classe")}</dt><dd>{snapshot.classe || "—"}</dd></div>
                <div><dt>{t("assuntos")}</dt><dd>{snapshot.assuntos.join("; ") || "—"}</dd></div>
                <div><dt>{t("orgao")}</dt><dd>{snapshot.orgaoJulgador || "—"}</dd></div>
                <div><dt>{t("filedOn")}</dt><dd>{formatDate(snapshot.dataAjuizamento, locale)}</dd></div>
              </dl>
              <p className="muted">{snapshot.partes.map((p) => p.name).join(" × ") || "—"}</p>
              {snapshot.movimentos[0] && <p className="muted">{t("lastMove")}: {snapshot.movimentos[0].name}</p>}
            </div>
            <div className="client-pick">
              <Combobox label={t("clientField")} value={clientId} options={clientOptions} searchable onChange={setClientId} />
              <Button icon={<UserPlus size={16} aria-hidden="true" />} onClick={() => setNewClient(true)}>{t("newClientInline")}</Button>
            </div>
            {selectedClient && (
              <p className="muted client-chip">
                <Avatar name={selectedClient.name} src={selectedClient.hasPhoto ? clientPhotoUrl(selectedClient) : null} size={24} />
                {selectedClient.name}
              </p>
            )}
          </>
        )}
      </div>
      {newClient && <ClientDrawer onClose={() => setNewClient(false)} onSaved={(c) => setClientId(String(c.id))} />}
    </Modal>
  );
}
