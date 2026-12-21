import { useEffect, useMemo, useRef, useState } from "react";
import { BellRing, CalendarClock, Check, CircleAlert } from "lucide-react";
import { diagnoseCnj, formatCnj, onlyDigits, parseCnj, tribunalFor } from "../shared/core";
import { addDaysYmd, formatDate, todayYmd } from "./format";
import { Button } from "./ui/Inputs";
import { useI18n, type Key } from "./i18n";

const EXAMPLE = "1002345-73.2024.8.26.0100";
const STEPS: Key[] = ["landStep0", "landStep1", "landStep2", "landStep3", "landStep4"];
type DlState = "open" | "moved" | "done";

export function Proof() {
  const { t, locale } = useI18n();
  const [numero, setNumero] = useState(EXAMPLE);
  const [stage, setStage] = useState(0);
  const [dl, setDl] = useState<DlState>("open");
  const steps = useRef<HTMLOListElement>(null);
  // Em telas estreitas a fila de passos rola na horizontal; o passo atual fica visível.
  useEffect(() => {
    const list = steps.current;
    const current = list?.children[stage] as HTMLElement | undefined;
    if (list && current) list.scrollLeft = current.offsetLeft - list.offsetLeft - (list.clientWidth - current.offsetWidth) / 2;
  }, [stage]);
  const digits = onlyDigits(numero);
  const diagnosis = diagnoseCnj(numero);
  const court = useMemo(() => {
    const p = parseCnj(numero);
    return p ? tribunalFor(p.segment, p.tribunalCode)?.nome ?? "" : "";
  }, [numero]);
  const due = addDaysYmd(todayYmd(), 10);
  const moved = addDaysYmd(due, 7);
  const move = "Juntada de petição de manifestação";

  const restart = () => { setStage(0); setDl("open"); setNumero(EXAMPLE); };
  const message = diagnosis === null ? t("landDigitOk", { court })
    : diagnosis === "incomplete" ? t("cnjIncomplete", { n: 20 - digits.length })
    : diagnosis === "check-digit" ? t("cnjCheck") : t("cnjTribunal");

  return (
    <div className="proof" aria-label={t("landProofLabel")}>
      <p className="proof-label"><span className="proof-dot" aria-hidden="true" />{t("landProofLabel")}</p>
      <ol className="proof-steps" ref={steps}>
        {STEPS.map((k, i) => (
          <li key={k} className={i === stage ? "is-current" : i < stage ? "is-past" : ""} aria-current={i === stage ? "step" : undefined}>
            {t(k)}
          </li>
        ))}
      </ol>

      <div className="proof-body" key={stage === 0 ? "s0" : "s1"}>
        {stage === 0 && (
          <form onSubmit={(e) => { e.preventDefault(); if (diagnosis === null) setStage(1); }}>
            <label className="field-label" htmlFor="proof-cnj">{t("cnjLabel")}</label>
            <input id="proof-cnj" className="input mono cnj-input" inputMode="numeric" value={numero} autoComplete="off"
              aria-invalid={diagnosis !== null && diagnosis !== "incomplete" ? true : undefined}
              onChange={(e) => setNumero(formatCnj(e.target.value))} />
            <p className={diagnosis === null ? "proof-msg is-ok" : "proof-msg"} role="status">
              {diagnosis === null ? <Check size={15} aria-hidden="true" /> : <CircleAlert size={15} aria-hidden="true" />}{message}
            </p>
          </form>
        )}
        {stage >= 1 && (
          <div className="proof-case">
            <div className="proof-cover">
              <p className="eyebrow">{court}</p>
              <p className="cnj serif">{formatCnj(numero)}</p>
              <p className="muted">Procedimento Comum Cível · Indenização por Dano Material</p>
              <p className="muted">Marina Duarte Exemplo × Construtora Horizonte Exemplo LTDA</p>
            </div>
            {stage >= 2 && <p className="proof-tracked"><Check size={15} aria-hidden="true" />{t("landExampleTracked")}</p>}
            <ol className="timeline proof-timeline">
              {stage >= 3 && (
                <li className="tl-item is-new settle">
                  <span className="tl-node" aria-hidden="true" />
                  <div className="tl-body"><p className="tl-name">{move}<span className="pill pill-soon">{t("newBadge")}</span></p>
                    <p className="tl-meta mono">{formatDate(todayYmd(), locale)}</p></div>
                </li>
              )}
              <li className="tl-item"><span className="tl-node" aria-hidden="true" />
                <div className="tl-body"><p className="tl-name">Conclusos para decisão</p><p className="tl-meta mono">28/11/2026</p></div></li>
              <li className="tl-item"><span className="tl-node" aria-hidden="true" />
                <div className="tl-body"><p className="tl-name">Expedição de intimação</p><p className="tl-meta mono">12/11/2026</p></div></li>
            </ol>
            {stage >= 3 && (
              <div className="proof-alert" role="status">
                <BellRing size={17} aria-hidden="true" />
                <div><strong>{t("landNewAlert", { move })}</strong><p className="muted">{t("landAlertPending")}</p></div>
              </div>
            )}
            {stage >= 4 && (
              <div className={`proof-deadline is-${dl}`} role="status">
                <CalendarClock size={17} aria-hidden="true" />
                <div><strong>{t("landDeadlineTitle")}</strong>
                  <p className="muted mono">{dl === "done" ? t("landDeadlineDone") : dl === "moved"
                    ? t("landDeadlineMoved", { date: formatDate(moved, locale) }) : t("landDeadlineDue", { date: formatDate(due, locale) })}</p></div>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="proof-actions">
        {stage === 0 && <Button className="btn-step" disabled={diagnosis !== null} onClick={() => setStage(1)}>{t("landValidate")}</Button>}
        {stage === 1 && <Button className="btn-step" onClick={() => setStage(2)}>{t("landTrack")}</Button>}
        {stage === 2 && <Button className="btn-step" onClick={() => setStage(3)}>{t("landSimulate")}</Button>}
        {stage === 3 && <Button className="btn-step" onClick={() => setStage(4)}>{t("landCreateDeadline")}</Button>}
        {stage === 4 && dl === "open" && <>
          <Button onClick={() => setDl("moved")}>{t("landReschedule")}</Button>
          <Button className="btn-step" onClick={() => setDl("done")}>{t("landDone")}</Button></>}
        {stage === 4 && dl === "moved" && <Button className="btn-step" onClick={() => setDl("done")}>{t("landDone")}</Button>}
        {stage === 4 && dl === "done" && <Button onClick={restart}>{t("landRestart")}</Button>}
        {stage > 0 && !(stage === 4 && dl === "done") && <Button variant="ghost" onClick={restart}>{t("landRestart")}</Button>}
      </div>
    </div>
  );
}
