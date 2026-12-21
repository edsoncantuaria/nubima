import { useMemo, useState } from "react";
import { Pencil, Plus, Search, Trash2, UsersRound, Gavel } from "lucide-react";
import { api, type Client } from "../api";
import { Avatar, Button } from "../ui/Inputs";
import { Menu } from "../ui/Menu";
import { useConfirm } from "../ui/Modal";
import { useToast } from "../ui/Toast";
import { useI18n } from "../i18n";
import { useWorkspace } from "../workspace";
import { ClientDrawer, clientPhotoUrl } from "./ClientDrawer";
import { EmptyState, PageHead } from "./Common";

export function ClientsView() {
  const { t } = useI18n();
  const notify = useToast();
  const confirm = useConfirm();
  const { clients, reload, go, setClientFilter } = useWorkspace();
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Client | "new" | null>(null);
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? clients.filter((c) => `${c.name} ${c.contact} ${c.document}`.toLowerCase().includes(q)) : clients;
  }, [clients, query]);

  const remove = async (c: Client) => {
    const ok = await confirm({
      title: t("confirmRemoveClientTitle"),
      text: t("confirmRemoveClientText", { name: c.name, n: c.caseCount }),
      cta: t("confirmRemoveClientCta"), danger: true,
    });
    if (!ok) return;
    await api.deleteClient(c.id);
    await reload("clients", "cases", "deadlines");
    notify({ text: t("clientRemoved") });
  };

  return (
    <section className="page" aria-labelledby="page-title">
      <PageHead title={t("clientsTitle")} id="page-title"
        actions={<Button variant="primary" icon={<Plus size={17} aria-hidden="true" />} onClick={() => setEditing("new")}>{t("newClient")}</Button>} />
      {clients.length === 0 ? (
        <EmptyState icon={<UsersRound size={28} aria-hidden="true" />} title={t("clientsEmptyTitle")} text={t("clientsEmptyText")}
          action={<Button variant="primary" onClick={() => setEditing("new")}>{t("newClient")}</Button>} />
      ) : (
        <>
          <div className="search-box">
            <Search size={17} aria-hidden="true" />
            <input className="search-input" aria-label={t("searchClients")} placeholder={t("searchClients")}
              value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <ul className="client-list">
            {rows.map((c) => (
              <li key={c.id} className="client-row">
                <Avatar name={c.name} src={c.hasPhoto ? clientPhotoUrl(c) : null} size={44} />
                <div className="client-main">
                  <p className="client-name">{c.name}</p>
                  <p className="muted client-sub">{[c.contact, c.document].filter(Boolean).join(" · ") || "—"}</p>
                </div>
                <button type="button" className="link client-cases" disabled={c.caseCount === 0}
                  onClick={() => { setClientFilter(String(c.id)); go("pauta"); }}>
                  <Gavel size={15} aria-hidden="true" />{t("clientCases", { n: c.caseCount })}
                </button>
                <Menu label={t("more")} items={[
                  { label: t("edit"), icon: <Pencil size={16} aria-hidden="true" />, onSelect: () => setEditing(c) },
                  { label: t("clientViewCases"), icon: <Gavel size={16} aria-hidden="true" />, hidden: c.caseCount === 0,
                    onSelect: () => { setClientFilter(String(c.id)); go("pauta"); } },
                  { label: t("remove"), icon: <Trash2 size={16} aria-hidden="true" />, danger: true, onSelect: () => void remove(c) },
                ]} />
              </li>
            ))}
          </ul>
        </>
      )}
      {editing && <ClientDrawer client={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
    </section>
  );
}
