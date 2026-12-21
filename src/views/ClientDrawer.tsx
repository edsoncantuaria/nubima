import { useEffect, useMemo, useState } from "react";
import { api, ApiError, type Client } from "../api";
import { Avatar, Button, FileButton, TextArea, TextInput } from "../ui/Inputs";
import { Modal } from "../ui/Modal";
import { useToast } from "../ui/Toast";
import { errorKey, useI18n } from "../i18n";
import { useWorkspace } from "../workspace";

export const clientPhotoUrl = (c: { id: number; updatedAt?: string }): string =>
  `/api/clients/${c.id}/photo?v=${encodeURIComponent(c.updatedAt ?? "")}`;

export function ClientDrawer({ client, onClose, onSaved }: {
  client?: Client; onClose: () => void; onSaved?: (c: Client) => void;
}) {
  const { t } = useI18n();
  const notify = useToast();
  const { reload } = useWorkspace();
  const [name, setName] = useState(client?.name ?? "");
  const [contact, setContact] = useState(client?.contact ?? "");
  const [document, setDocument] = useState(client?.document ?? "");
  const [notes, setNotes] = useState(client?.notes ?? "");
  const [photo, setPhoto] = useState<File | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [error, setError] = useState("");
  const [nameError, setNameError] = useState("");
  const [busy, setBusy] = useState(false);
  const preview = useMemo(() => (photo ? URL.createObjectURL(photo) : null), [photo]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const existing = client?.hasPhoto && !removePhoto ? clientPhotoUrl(client) : null;
  const shown = preview ?? existing;

  const pickPhoto = (file: File) => {
    if (file.size > 2 * 1024 * 1024 || !file.type.startsWith("image/")) { setError(t("error.photo-invalid")); return; }
    setError("");
    setPhoto(file);
    setRemovePhoto(false);
  };

  const submit = async () => {
    setError("");
    if (name.trim().length < 2) { setNameError(t("error.client-name-required")); return; }
    setNameError("");
    setBusy(true);
    try {
      const form = new FormData();
      form.set("name", name.trim());
      form.set("contact", contact.trim());
      form.set("document", document.trim());
      form.set("notes", notes.trim());
      if (photo) form.set("photo", photo);
      if (removePhoto && !photo) form.set("removePhoto", "1");
      const { client: saved } = await api.saveClient(client?.id ?? null, form);
      await reload("clients", "cases", "deadlines");
      notify({ text: t("clientSaved") });
      onSaved?.(saved);
      onClose();
    } catch (e) {
      setError(t(errorKey(e instanceof ApiError ? e.code : "network-error")));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={client ? t("editClient") : t("newClient")} variant="drawer" onClose={onClose}
      footer={<>
        <Button onClick={onClose}>{t("cancel")}</Button>
        <Button variant="primary" busy={busy} onClick={() => void submit()}>{busy ? t("saving") : t("save")}</Button>
      </>}>
      <div className="form-stack">
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="photo-row">
          <Avatar name={name || "?"} src={shown} size={64} />
          <div className="photo-actions">
            <FileButton label={shown ? t("photoChange") : t("photoChoose")} onFile={pickPhoto} />
            {shown && <Button variant="ghost" onClick={() => { setPhoto(null); setRemovePhoto(true); }}>{t("photoRemove")}</Button>}
            <p className="field-hint">{t("photoHint")}</p>
          </div>
        </div>
        <TextInput label={t("clientName")} value={name} data-autofocus maxLength={160}
          onChange={(e) => setName(e.target.value)} error={nameError} />
        <TextInput label={t("clientContact")} value={contact} maxLength={200} onChange={(e) => setContact(e.target.value)} />
        <TextInput label={t("clientDocument")} value={document} maxLength={60} className="mono" onChange={(e) => setDocument(e.target.value)} />
        <TextArea label={t("clientNotes")} value={notes} rows={3} maxLength={2000} onChange={(e) => setNotes(e.target.value)} />
      </div>
    </Modal>
  );
}
