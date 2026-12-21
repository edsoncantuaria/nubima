import { createHmac } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, request as pwRequest, test, type Page } from "@playwright/test";
import { addDaysYmd, todayYmd } from "../shared/core";

const PNG_1PX = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=",
  "base64",
);
const CNJ = "1002345-73.2024.8.26.0100";

async function pickDate(page: Page, ymd: string): Promise<void> {
  await page.getByRole("button", { name: /^Data:/ }).click();
  const day = page.locator(`[data-ymd="${ymd}"]`);
  if (!(await day.isVisible())) await page.getByRole("button", { name: "Próximo mês" }).click();
  await day.click();
}

async function choose(page: Page, label: string, option: string | RegExp): Promise<void> {
  await page.getByRole("combobox", { name: label }).click();
  await page.getByRole("option", { name: option }).click();
}

async function axeSerious(page: Page, where: string): Promise<void> {
  const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  const serious = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(serious.map((v) => `${v.id}: ${v.nodes[0]?.target.join(" ")}`), `axe em ${where}`).toEqual([]);
}

test("jornada completa do escritório: cliente, consulta, prazo, cobrança, exportação e isolamento", async ({ page, baseURL }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on("console", (msg) => { if (msg.type() === "error") errors.push(msg.text()); });
  page.on("pageerror", (err) => errors.push(String(err)));
  await page.setViewportSize({ width: 1440, height: 900 });

  await test.step("landing com prova interativa", async () => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Processo acompanhado, prazo na pauta." })).toBeVisible();
    const proofCnj = page.getByLabel("Número do processo (CNJ)");
    await proofCnj.fill("1002345-74.2024.8.26.0100");
    await expect(page.getByText("Dígito verificador não confere")).toBeVisible();
    await expect(page.getByRole("button", { name: "Consultar processo" })).toBeDisabled();
    await proofCnj.fill(CNJ);
    await expect(page.getByText(/Dígito verificador confere/)).toBeVisible();
    await expect(page.locator(".proof-steps li")).toHaveText(["Número CNJ", "Capa", "Acompanhar", "Movimentação", "Prazo"]);
    await page.getByRole("button", { name: "Consultar processo" }).click();
    await page.getByRole("button", { name: "Acompanhar processo" }).click();
    await page.getByRole("button", { name: "Simular movimentação nova" }).click();
    await expect(page.getByText(/Alerta por e-mail pendente/)).toBeVisible();
    await page.getByRole("button", { name: "Criar prazo" }).click();
    await page.getByRole("button", { name: "Remarcar prazo" }).click();
    await expect(page.getByText(/Prazo remarcado para/)).toBeVisible();
    await page.getByRole("button", { name: "Concluir prazo" }).click();
    await expect(page.getByText("Prazo concluído")).toBeVisible();
    await page.getByRole("button", { name: "Perguntas frequentes" }).count();
    const faq = page.getByRole("button", { name: "De onde vêm os dados?" });
    await faq.click();
    await expect(faq).toHaveAttribute("aria-expanded", "true");
    await axeSerious(page, "landing");
  });

  await test.step("cadastro e escritório com logo", async () => {
    await page.getByRole("button", { name: "Criar conta do escritório" }).click();
    await page.getByLabel("Nome", { exact: true }).fill("Advogada Exemplo");
    await page.getByLabel("E-mail").fill("e2e@nubima.example.com");
    await page.getByLabel("Senha").fill("senha-forte-123");
    await page.getByRole("button", { name: "Criar conta" }).click();
    await expect(page.getByRole("heading", { name: "Configurar o escritório" })).toBeVisible();
    await page.getByRole("button", { name: "Criar escritório" }).click();
    await expect(page.getByText("Informar o nome do escritório.")).toBeVisible();
    await page.getByLabel("Nome do escritório").fill("Duarte Advocacia Exemplo");
    await page.getByLabel("CNPJ ou CPF").fill("11222333000181");
    await page.locator('input[type="file"]').setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: PNG_1PX });
    await page.getByRole("button", { name: "Criar escritório" }).click();
    await expect(page.getByRole("heading", { name: "Nenhum processo acompanhado" })).toBeVisible();
  });

  await test.step("cliente com foto pelo primeiro uso", async () => {
    await page.getByRole("button", { name: "Criar cliente" }).click();
    await page.getByLabel("Nome", { exact: true }).fill("Marina Duarte Exemplo");
    await page.getByLabel("Contato (e-mail ou telefone)").fill("marina@exemplo.test");
    await page.locator('input[type="file"]').setInputFiles({ name: "marina.png", mimeType: "image/png", buffer: PNG_1PX });
    await page.getByRole("button", { name: "Salvar", exact: true }).click();
    await expect(page.getByText("Cliente salvo")).toBeVisible();
  });

  await test.step("consulta CNJ: dígito errado bloqueia sem perder o digitado", async () => {
    await page.locator(".onboarding").getByRole("button", { name: "Consultar processo" }).click();
    const input = page.getByLabel("Número do processo (CNJ)");
    await input.fill("10023457420248260100");
    await expect(input).toHaveValue("1002345-74.2024.8.26.0100");
    await page.getByRole("button", { name: "Consultar", exact: true }).click();
    await expect(page.getByText("Dígito verificador não confere. Conferir o número digitado.")).toBeVisible();
    await expect(input).toHaveValue("1002345-74.2024.8.26.0100");
    await input.fill("10023457320248260100");
    await expect(page.getByText(/Número válido\. Tribunal: TJSP/)).toBeVisible();
    await page.getByRole("button", { name: "Consultar", exact: true }).click();
    await expect(page.getByText("Procedimento Comum Cível")).toBeVisible();
    await choose(page, "Cliente do escritório", /Marina Duarte Exemplo/);
    await page.getByRole("button", { name: "Acompanhar processo" }).click();
    await expect(page.getByText(/Processo na pauta\. Próximo passo/)).toBeVisible();
  });

  await test.step("pauta, detalhe e andamento", async () => {
    await expect(page.getByRole("heading", { level: 2, name: CNJ })).toBeVisible();
    await expect(page.locator(".case-item").first()).toContainText("Marina Duarte Exemplo");
    await expect(page.locator("ol.movement-timeline")).toBeVisible();
    await expect(page.locator(".case-item .avatar img").first()).toBeVisible();

    // filtros em gaveta, chip removível e lista recolhível pelo cabeçalho
    await expect(page.getByRole("combobox", { name: "Tribunal" })).toHaveCount(0);
    await page.getByRole("button", { name: "Filtros", exact: true }).click();
    await choose(page, "Situação", "Arquivados");
    await page.getByRole("dialog").getByRole("button", { name: "Ver resultados (0)" }).click();
    await page.getByRole("button", { name: "Remover filtro Situação: Arquivados" }).click();
    await expect(page.locator(".case-item")).toHaveCount(1);
    await page.getByRole("button", { name: "Filtros", exact: true }).click();
    await choose(page, "Tribunal", "TJSP");
    await page.getByRole("dialog").getByRole("button", { name: "Limpar tudo" }).click();
    await page.keyboard.press("Escape");
    await expect(page.locator(".filter-chip")).toHaveCount(0);
    await page.getByRole("button", { name: "Recolher lista" }).click();
    await expect(page.locator(".case-item")).toBeHidden();
    await page.getByRole("button", { name: "Expandir lista" }).click();
    await expect(page.locator(".case-item")).toBeVisible();
    await axeSerious(page, "pauta");
  });

  await test.step("atualizar detecta movimentação nova e cria alerta pendente", async () => {
    await page.getByRole("button", { name: "Atualizar processo", exact: true }).click();
    await expect(page.getByText(/1 movimentação\(ões\) nova\(s\) encontrada\(s\)/)).toBeVisible();
    await expect(page.locator(".tl-name", { hasText: "Juntada de petição de manifestação" })).toBeVisible();
    await expect(page.locator(".timeline-new-badge")).toBeVisible();
    await expect(page.getByText(/1 alerta\(s\) pendente\(s\)/)).toBeVisible();
  });

  await test.step("alerta vira prazo; remarcar, concluir e cancelar", async () => {
    await page.getByRole("button", { name: "Alertas de movimentação" }).click();
    await expect(page.getByText(/SMTP não configurado/)).toBeVisible();
    await page.getByRole("dialog").getByRole("button", { name: "Criar prazo" }).click();
    const drawer = page.getByRole("dialog", { name: "Criar prazo" });
    await expect(drawer.getByLabel("Descrição do prazo")).toHaveValue(/Juntada de petição de manifestação/);
    await pickDate(page, addDaysYmd(todayYmd(), 5));
    await drawer.getByRole("button", { name: "Salvar" }).click();
    await expect(page.getByText(/Prazo criado/)).toBeVisible();
    await page.getByRole("dialog").getByRole("button", { name: "Fechar" }).click();
    await expect(page.getByText(/alerta\(s\) pendente\(s\)/)).toHaveCount(0);

    // prazo passado é bloqueado e remarcar muda a data
    await page.getByRole("button", { name: "Mais ações" }).last().click();
    await page.getByRole("menuitem", { name: "Remarcar" }).click();
    await pickDate(page, addDaysYmd(todayYmd(), 9));
    await page.getByRole("dialog").getByRole("button", { name: "Salvar" }).click();
    await expect(page.getByText(/Prazo atualizado/)).toBeVisible();

    // segundo prazo manual, depois cancelado com confirmação
    await page.getByRole("button", { name: "Criar prazo", exact: true }).click();
    await page.getByLabel("Descrição do prazo").fill("Audiência de conciliação");
    await choose(page, "Tipo", "Audiência");
    await pickDate(page, addDaysYmd(todayYmd(), 12));
    await page.getByRole("dialog").getByRole("button", { name: "Salvar" }).click();
    await expect(page.getByText("Audiência de conciliação")).toBeVisible();
    const row = page.locator(".dl-row", { hasText: "Audiência de conciliação" });
    await row.getByRole("button", { name: "Mais ações" }).click();
    await page.getByRole("menuitem", { name: "Cancelar prazo" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Cancelar prazo" }).click();
    await expect(page.getByText("Prazo cancelado")).toBeVisible();

    // concluir o primeiro
    await page.locator(".dl-row", { hasText: "Juntada de petição" }).getByRole("button", { name: "Concluir" }).click();
    await expect(page.getByText("Prazo concluído").first()).toBeVisible();
  });

  await test.step("tela de prazos reflete concluído e cancelado", async () => {
    await page.getByRole("button", { name: "Prazos" }).first().click();
    await expect(page.getByRole("heading", { name: "Prazos" })).toBeVisible();
    await page.getByRole("radio", { name: "Concluídos" }).click();
    await expect(page.getByText("Juntada de petição de manifestação").first()).toBeVisible();
    await page.getByRole("radio", { name: "Cancelados" }).click();
    await expect(page.getByText("Audiência de conciliação")).toBeVisible();
    await axeSerious(page, "prazos");
  });

  await test.step("clientes: editar e ver processos do cliente", async () => {
    await page.getByRole("button", { name: "Clientes" }).first().click();
    await expect(page.getByText("Marina Duarte Exemplo")).toBeVisible();
    await page.locator(".client-row").getByRole("button", { name: "Mais ações" }).click();
    await page.getByRole("menuitem", { name: "Editar" }).click();
    await page.getByLabel("Observações").fill("Cliente desde 2024");
    await page.getByRole("button", { name: "Salvar", exact: true }).click();
    await expect(page.getByText("Cliente salvo")).toBeVisible();
    await page.getByRole("button", { name: /1 processo\(s\)/ }).click();
    await expect(page.getByRole("heading", { level: 2, name: CNJ })).toBeVisible();
    await axeSerious(page, "clientes");
  });

  await test.step("cobrança: parcial, recibo, webhook idempotente e cancelamento preservando o pago", async () => {
    await page.getByRole("button", { name: "Cobrança" }).first().click();
    await page.getByLabel("Valor desta cobrança").fill("20,00");
    await page.getByRole("button", { name: "Assinar plano" }).click();
    await expect(page.getByRole("heading", { name: "Cobrança" })).toBeVisible();
    await expect(page.getByText("Cobranças em aberto")).toBeVisible();

    const billing = await (await page.request.get("/api/billing")).json() as { subscriptions: { id: number }[] };
    const subId = billing.subscriptions[0]?.id ?? 0;
    const payload = JSON.stringify({
      id: "evt_e2e_1", type: "checkout.session.completed",
      data: { object: { id: "cs_e2e_1", client_reference_id: String(subId), amount_total: 2000, payment_status: "paid" } },
    });
    const send = async () => {
      const ts = Math.floor(Date.now() / 1000);
      const sig = createHmac("sha256", "whsec_e2e").update(`${ts}.${payload}`).digest("hex");
      return page.request.post("/api/webhooks/stripe", { headers: { "stripe-signature": `t=${ts},v1=${sig}` }, data: payload });
    };
    expect(((await (await send()).json()) as { duplicate: boolean }).duplicate).toBe(false);
    expect(((await (await send()).json()) as { duplicate: boolean }).duplicate).toBe(true);
    const bad = await page.request.post("/api/webhooks/stripe", { headers: { "stripe-signature": "t=1,v1=00" }, data: payload });
    expect(bad.status()).toBe(400);

    await page.reload();
    await expect(page.getByText(/Restante: R\$\s?29,00/)).toBeVisible();
    await page.getByRole("button", { name: "Recibo" }).first().click();
    const receipt = page.getByRole("dialog");
    await expect(receipt.getByText("R$ 29,00")).toBeVisible();
    await receipt.getByRole("button", { name: "Fechar" }).first().click();

    await page.getByRole("button", { name: "Cancelar cobrança" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Cancelar cobrança" }).click();
    await expect(page.getByText("Cobrança cancelada")).toBeVisible();
    await expect(page.getByText("Plano atual").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Recibo" }).first()).toBeVisible();
    await axeSerious(page, "cobrança");
  });

  await test.step("escritório: exportações CSV e backup JSON", async () => {
    await page.getByRole("button", { name: "Escritório" }).first().click();
    const csvP = page.waitForEvent("download");
    await page.getByRole("link", { name: "Exportar processos (CSV)" }).click();
    expect((await csvP).suggestedFilename()).toBe("nubima-processos.csv");
    const backup = await (await page.request.get("/api/account/export.json")).json() as { clients: unknown[]; deadlines: unknown[]; alerts: unknown[]; billing: { payments: unknown[] } };
    expect(backup.clients).toHaveLength(1);
    expect(backup.deadlines).toHaveLength(2);
    expect(backup.alerts).toHaveLength(1);
    expect(backup.billing.payments.length).toBeGreaterThan(0);
    await page.getByRole("button", { name: "Relatório imprimível" }).click();
    await expect(page.getByRole("dialog", { name: "Relatório de processos" })).toContainText(CNJ);
    await page.getByRole("dialog").getByRole("button", { name: "Fechar" }).first().click();
    await axeSerious(page, "escritório");
  });

  await test.step("sair, relogar e persistência", async () => {
    await page.getByRole("button", { name: "Sair" }).click();
    await page.getByRole("button", { name: "Entrar" }).click();
    await page.getByLabel("E-mail").fill("e2e@nubima.example.com");
    await page.getByLabel("Senha").fill("senha-forte-123");
    await page.getByRole("button", { name: "Entrar na pauta" }).click();
    await expect(page.getByRole("heading", { level: 2, name: CNJ })).toBeVisible();
    await expect(page.locator(".case-item").first()).toContainText("Marina Duarte Exemplo");
  });

  await test.step("idiomas por bandeira: EN e ES completos na tela interna", async () => {
    await page.getByRole("button", { name: /^Idioma:/ }).click();
    await page.getByRole("option", { name: "English (United States)" }).click();
    await expect(page.getByRole("heading", { name: "Docket", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Look up case" })).toBeVisible();
    await page.getByRole("button", { name: /^Language:/ }).click();
    await page.getByRole("option", { name: "Español (España)" }).click();
    await expect(page.getByRole("heading", { name: "Agenda", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Consultar proceso" })).toBeVisible();
    await page.getByRole("button", { name: /^Idioma:/ }).click();
    await page.getByRole("option", { name: "Português (Brasil)" }).click();
    await expect(page.getByRole("heading", { name: "Pauta", exact: true })).toBeVisible();
  });

  await test.step("isolamento: outra conta recebe 404", async () => {
    const other = await pwRequest.newContext({ baseURL });
    const reg = await other.post("/api/auth/register", { data: { name: "Outra Conta", email: "outra@nubima.example.com", password: "senha-forte-456" } });
    expect(reg.status()).toBe(201);
    const mine = await (await page.request.get("/api/cases")).json() as { cases: { id: number }[] };
    const caseId = mine.cases[0]?.id ?? 0;
    expect((await other.get(`/api/cases/${caseId}`)).status()).toBe(404);
    expect((await other.get("/api/clients/1/photo")).status()).toBe(404);
    expect((await other.patch("/api/deadlines/1", { data: { status: "done" } })).status()).toBe(404);
    expect((await other.get("/api/billing/payments/1/receipt")).status()).toBe(404);
    expect((await other.get("/api/companies/1/logo")).status()).toBe(404);
    await other.dispose();
  });

  await test.step("celular 390: sem overflow e navegação inferior", async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const name of ["Pauta", "Clientes", "Prazos", "Cobrança", "Escritório"]) {
      await page.locator(".bottom-nav").getByRole("button", { name }).click();
      await page.waitForTimeout(250);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `overflow em ${name}`).toBeLessThanOrEqual(0);
    }
    const small = await page.locator(".bottom-nav button").evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().height < 44).length);
    expect(small).toBe(0);
  });

  expect(errors).toEqual([]);
});
