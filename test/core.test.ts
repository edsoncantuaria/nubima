import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import {
  cnjCheckDigit, formatCnj, isValidCnj, newMovements, parseCnj, parseMoneyInput, tribunalFor,
} from "../shared/core";
import { DataJudError, lookupCase, parseDataJudHit } from "../server/datajud";
import { verifyMercadoPagoSignature, verifyStripeSignature } from "../server/providers";

describe("número CNJ", () => {
  it("valida dígito verificador módulo 97", () => {
    expect(isValidCnj("1002345-73.2024.8.26.0100")).toBe(true);
    expect(isValidCnj("10023457320248260100")).toBe(true);
    expect(isValidCnj("1002345-67.2024.8.26.0100")).toBe(false);
    expect(isValidCnj("123")).toBe(false);
    expect(cnjCheckDigit("100234520248260100")).toBe("73");
  });
  it("formata com máscara progressiva", () => {
    expect(formatCnj("10023457320248260100")).toBe("1002345-73.2024.8.26.0100");
    expect(formatCnj("1002345")).toBe("1002345");
    expect(formatCnj("100234573")).toBe("1002345-73");
    const parts = parseCnj("5001234-37.2023.4.03.6100");
    expect(parts?.segment).toBe("4");
    expect(parts?.tribunalCode).toBe("03");
  });
});

describe("tribunal pelo segmento J.TR", () => {
  it("mapeia os principais tribunais", () => {
    expect(tribunalFor("8", "26")?.alias).toBe("tjsp");
    expect(tribunalFor("8", "19")?.alias).toBe("tjrj");
    expect(tribunalFor("8", "07")?.alias).toBe("tjdft");
    expect(tribunalFor("4", "03")?.alias).toBe("trf3");
    expect(tribunalFor("4", "06")?.alias).toBe("trf6");
    expect(tribunalFor("5", "02")?.alias).toBe("trt2");
    expect(tribunalFor("5", "00")?.alias).toBe("tst");
    expect(tribunalFor("3", "00")?.alias).toBe("stj");
    expect(tribunalFor("1", "00")?.alias).toBe("stf");
    expect(tribunalFor("6", "00")?.alias).toBe("tse");
    expect(tribunalFor("6", "26")?.alias).toBe("tre-sp");
  });
  it("recusa segmento desconhecido", () => {
    expect(tribunalFor("8", "99")).toBeNull();
    expect(tribunalFor("4", "09")).toBeNull();
    expect(tribunalFor("0", "00")).toBeNull();
  });
});

describe("parse da resposta DataJud", () => {
  it("extrai capa, partes e movimentações ordenadas com complementos", () => {
    const snapshot = parseDataJudHit({
      numeroProcesso: "10023457320248260100",
      classe: { codigo: 7, nome: "Procedimento Comum Cível" },
      assuntos: [{ codigo: 1, nome: "Dano Material" }],
      orgaoJulgador: { codigo: 1, nome: "2ª Vara Cível" },
      dataAjuizamento: "2024-03-14T00:00:00.000Z",
      grau: "G1",
      formato: { nome: "Eletrônico" },
      sistema: { nome: "e-SAJ" },
      nivelSigilo: 1,
      partes: [{ polo: "ATIVO", nome: "Marina Exemplo", advogados: [{ nome: "Dra. Paula" }] }],
      movimentos: [
        { codigo: 60, nome: "Intimação", dataHora: "2026-11-12T00:00:00.000Z",
          complementosTabelados: [{ nome: "Prazo", valor: "15 dias" }] },
        { codigo: 51, nome: "Juntada", dataHora: "2026-12-10T00:00:00.000Z", complementosTabelados: [] },
      ],
    }, "10023457320248260100", "tjsp", "TJSP");
    expect(snapshot.classe).toBe("Procedimento Comum Cível");
    expect(snapshot.nivelSigilo).toBe(1);
    expect(snapshot.partes[0]?.lawyers).toEqual(["Dra. Paula"]);
    expect(snapshot.movimentos.map((m) => m.name)).toEqual(["Juntada", "Intimação"]);
    expect(snapshot.movimentos[1]?.complements).toEqual(["Prazo: 15 dias"]);
  });
  it("detecta movimentação nova sem repetir as antigas", () => {
    const before = [{ code: 1, name: "A", at: "2026-01-01", complements: [] }];
    const after = [
      { code: 2, name: "B", at: "2026-02-01", complements: [] },
      { code: 1, name: "A", at: "2026-01-01", complements: [] },
    ];
    expect(newMovements(before, after).map((m) => m.name)).toEqual(["B"]);
  });
});

describe("lookupCase com dublê de fetch", () => {
  const numero = "1002345-73.2024.8.26.0100";
  afterEach(() => {
    process.env.DATAJUD_API_KEY = "test-key";
  });
  it("sem chave falha claro, sem inventar dado", async () => {
    delete process.env.DATAJUD_API_KEY;
    await expect(lookupCase(numero)).rejects.toMatchObject({ code: "datajud-not-configured" });
  });
  it("número inválido e tribunal não suportado", async () => {
    await expect(lookupCase("1002345-67.2024.8.26.0100"))
      .rejects.toMatchObject({ code: "cnj-invalid" });
    const base = "000000120248990100";
    const dv = cnjCheckDigit(base);
    await expect(lookupCase(`0000001-${dv}.2024.8.99.0100`))
      .rejects.toMatchObject({ code: "tribunal-unsupported" });
  });
  it("mapeia 401, 429, 5xx e ausência de hits", async () => {
    const stub = (status: number, body: unknown = {}) =>
      (async () => new Response(JSON.stringify(body), { status })) as typeof fetch;
    await expect(lookupCase(numero, stub(401))).rejects.toMatchObject({ code: "datajud-auth" });
    await expect(lookupCase(numero, stub(429))).rejects.toMatchObject({ code: "datajud-rate" });
    await expect(lookupCase(numero, stub(500))).rejects.toMatchObject({ code: "datajud-unavailable" });
    await expect(lookupCase(numero, stub(200, { hits: { hits: [] } })))
      .rejects.toMatchObject({ code: "case-not-found" });
    const boom = (async () => { throw new Error("network"); }) as typeof fetch;
    await expect(lookupCase(numero, boom)).rejects.toBeInstanceOf(DataJudError);
  });
  it("envia Authorization APIKey para o índice do tribunal", async () => {
    let seenUrl = "";
    let seenAuth = "";
    const stub = (async (url: string, init: RequestInit) => {
      seenUrl = String(url);
      seenAuth = String((init.headers as Record<string, string>)["Authorization"]);
      return new Response(JSON.stringify({
        hits: { hits: [{ _source: { numeroProcesso: "10023457320248260100", movimentos: [] } }] },
      }), { status: 200 });
    }) as typeof fetch;
    const snapshot = await lookupCase(numero, stub);
    expect(seenUrl).toContain("/api_publica_tjsp/_search");
    expect(seenAuth).toBe("APIKey test-key");
    expect(snapshot.tribunalAlias).toBe("tjsp");
  });
});

describe("dinheiro e assinaturas de webhook", () => {
  it("parseia valor digitado em reais", () => {
    expect(parseMoneyInput("119,00")).toBe(11900);
    expect(parseMoneyInput("1.234,56")).toBe(123456);
    expect(parseMoneyInput("abc")).toBeNull();
  });
  it("verifica assinatura Stripe e recusa adulterada", () => {
    const payload = JSON.stringify({ type: "checkout.session.completed" });
    const t = Math.floor(Date.now() / 1000);
    const sig = createHmac("sha256", "whsec_test").update(`${t}.${payload}`).digest("hex");
    expect(verifyStripeSignature(payload, `t=${t},v1=${sig}`, "whsec_test")).toBe(true);
    expect(verifyStripeSignature(payload, `t=${t},v1=${"0".repeat(64)}`, "whsec_test")).toBe(false);
  });
  it("verifica assinatura Mercado Pago", () => {
    const manifest = "id:123;request-id:req-1;ts:1700000000;";
    const sig = createHmac("sha256", "mp-secret").update(manifest).digest("hex");
    expect(verifyMercadoPagoSignature(`ts=1700000000,v1=${sig}`, "req-1", "123", "mp-secret")).toBe(true);
    expect(verifyMercadoPagoSignature(`ts=1700000000,v1=${sig}`, "req-1", "999", "mp-secret")).toBe(false);
  });
});
