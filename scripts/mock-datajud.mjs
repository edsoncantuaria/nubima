// Local DataJud (and Stripe Checkout) double for tests and screenshots. Never used in production:
// the app only reaches it when DATAJUD_BASE_URL points here (tests set that).
import { createServer } from "node:http";

const CASES = {
  "10023457320248260100": {
    numeroProcesso: "10023457320248260100",
    classe: { codigo: 7, nome: "Procedimento Comum Cível" },
    assuntos: [{ codigo: 10431, nome: "Indenização por Dano Material" }],
    orgaoJulgador: { codigo: 100, nome: "2ª Vara Cível da Comarca da Capital" },
    dataAjuizamento: "2024-03-14T00:00:00.000Z",
    grau: "G1",
    formato: { codigo: 1, nome: "Eletrônico" },
    sistema: { codigo: 1, nome: "e-SAJ" },
    nivelSigilo: 0,
    partes: [
      { polo: "ATIVO", nome: "Marina Duarte Exemplo", tipoPessoa: "FISICA",
        advogados: [{ nome: "Dra. Paula Exemplo OAB/SP 000.001" }] },
      { polo: "PASSIVO", nome: "Construtora Horizonte Exemplo LTDA", tipoPessoa: "JURIDICA",
        advogados: [{ nome: "Dr. Rafael Exemplo OAB/SP 000.002" }] },
    ],
    movimentosBase: [
      { codigo: 60, nome: "Expedição de intimação", dataHora: "2026-11-12T16:40:00.000Z",
        complementosTabelados: [{ codigo: 1, nome: "Prazo", valor: "15 dias" }] },
      { codigo: 11, nome: "Conclusos para decisão", dataHora: "2026-11-28T09:05:00.000Z",
        complementosTabelados: [] },
    ],
    movimentoNovo: { codigo: 51, nome: "Juntada de petição de manifestação",
      dataHora: "2026-12-10T14:32:00.000Z", complementosTabelados: [] },
  },
  "50012343720234036100": {
    numeroProcesso: "50012343720234036100",
    classe: { codigo: 65, nome: "Ação Civil Pública" },
    assuntos: [{ codigo: 10395, nome: "Meio Ambiente" }],
    orgaoJulgador: { codigo: 6100, nome: "3ª Vara Federal de São Paulo" },
    dataAjuizamento: "2023-08-02T00:00:00.000Z",
    grau: "G1",
    formato: { codigo: 1, nome: "Eletrônico" },
    sistema: { codigo: 2, nome: "PJe" },
    nivelSigilo: 0,
    partes: [
      { polo: "ATIVO", nome: "Ministério Público Federal", tipoPessoa: "JURIDICA", advogados: [] },
      { polo: "PASSIVO", nome: "Indústria Exemplo S.A.", tipoPessoa: "JURIDICA", advogados: [] },
    ],
    movimentosBase: [
      { codigo: 26, nome: "Distribuído por sorteio", dataHora: "2023-08-02T10:00:00.000Z",
        complementosTabelados: [] },
      { codigo: 132, nome: "Recebidos os autos", dataHora: "2026-10-20T11:15:00.000Z",
        complementosTabelados: [] },
    ],
    movimentoNovo: null,
  },
};

export function startMockDataJud(port) {
  const calls = new Map();
  const server = createServer((req, res) => {
    const send = (status, body) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(body));
    };
    if (req.method === "POST" && req.url === "/v1/checkout/sessions") {
      // Stripe Checkout double: returns a session pointing back to the app billing page.
      let form = "";
      req.on("data", (chunk) => { form += chunk; });
      req.on("end", () => {
        const success = new URLSearchParams(form).get("success_url") ?? "";
        const origin = success.split("/?")[0];
        send(200, { id: `cs_test_${Date.now()}`, url: `${origin}/?billing=ok#billing` });
      });
      return;
    }
    if (req.headers.authorization !== "APIKey test-key") {
      send(401, { error: "unauthorized" });
      return;
    }
    let raw = "";
    req.on("data", (chunk) => { raw += chunk; });
    req.on("end", () => {
      let numero = "";
      try {
        const body = JSON.parse(raw);
        numero = String(body?.query?.match?.numeroProcesso ?? "");
      } catch { numero = ""; }
      const found = CASES[numero];
      if (!found) {
        send(200, { hits: { total: { value: 0 }, hits: [] } });
        return;
      }
      const count = (calls.get(numero) ?? 0) + 1;
      calls.set(numero, count);
      const movimentos = [...found.movimentosBase];
      if (found.movimentoNovo && count >= 3) movimentos.push(found.movimentoNovo);
      const { movimentosBase, movimentoNovo, ...source } = found;
      void movimentosBase; void movimentoNovo;
      send(200, {
        hits: {
          total: { value: 1 },
          hits: [{ _index: req.url, _source: { ...source, movimentos } }],
        },
      });
    });
  });
  return new Promise((resolve) => {
    server.listen(port, "127.0.0.1", () => resolve(server));
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const port = Number(process.env.MOCK_DATAJUD_PORT ?? 8899);
  startMockDataJud(port).then(() => {
    process.stdout.write(`mock datajud on ${port}\n`);
  });
}
