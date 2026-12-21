import { useMemo, useState } from "react";
import { api, ApiError, type SavedCase } from "../api";
import { TAGS } from "../../shared/core";
import { Button, TextArea } from "../ui/Inputs";
import { Combobox } from "../ui/Combobox";
import { Modal } from "../ui/Modal";
import { useToast } from "../ui/Toast";
import { errorKey, useI18n, type Key } from "../i18n";
import { useWorkspace } from "../workspace";

export function CaseEditDrawer({ item, onClose }: { item: SavedCase; onClose: () => void }) {
  const { t } = useI18n();
  const notify = useToast();
  const { clients, reload } = useWorkspace();
  const [clientId, setClientId] = useState(item.clientId ? String(item.clientId) : "");
  const [tag, setTag] = useState(item.tag);
  const [note, setNote] = useState(item.note);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const clientOptions = useMemo(() => [{ value: "", label: t("clientNone") },
    ...clients.map((c) => ({ value: String(c.id), label: c.name, hint: c.contact }))], [clients, t]);
  const tagOptions = [{ value: "", label: t("none") }, ...TAGS.map((x) => ({ value: x, label: t(`tag.${x}` as Key) }))];

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      await api.patchCase(item.id, { clientId: clientId ? Number(clientId) : null, tag, note });
      await reload("cases", "clients", "deadlines");
      notify({ text: t("caseSaved") });
      onClose();
    } catch (e) {
      setError(t(errorKey(e instanceof ApiError ? e.code : "network-error")));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={t("noteEdit")} variant="drawer" onClose={onClose}
      footer={<>
        <Button onClick={onClose}>{t("cancel")}</Button>
        <Button variant="primary" busy={busy} onClick={() => void submit()}>{busy ? t("saving") : t("save")}</Button>
      </>}>
      <div className="form-stack">
        {error && <p className="form-error" role="alert">{error}</p>}
        <p className="mono sheet-text">{item.numeroFormatado}</p>
        <Combobox label={t("clientField")} value={clientId} options={clientOptions} searchable onChange={setClientId} />
        <Combobox label={t("tag")} value={tag} options={tagOptions} onChange={setTag} />
        <TextArea label={t("note")} value={note} rows={5} maxLength={4000} placeholder={t("notePlaceholder")}
          onChange={(e) => setNote(e.target.value)} />
      </div>
    </Modal>
  );
}
