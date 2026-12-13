import { expect, test } from "@playwright/test";

const PNG_1PX = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=",
  "base64",
);

test("fluxo completo: cadastro, escritório, consulta, capa, alerta, plano", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (msg) => { if (msg.type() === "error") errors.push(msg.text()); });
  page.on("pageerror", (err) => errors.push(String(err)));

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /capa guardada na estante/i })).toBeVisible();
  await expect(page.getByText("Capa de exemplo, dados fictícios")).toBeVisible();

  await page.getByRole("button", { name: "Consultar o primeiro processo" }).click();
  await page.getByLabel("Nome").fill("Advogada Exemplo");
  await page.getByLabel("E-mail").fill("e2e@dozra.example.com");
  await page.getByLabel("Senha").fill("senha-forte-123");
  await page.getByRole("button", { name: "Criar conta" }).click();

  await expect(page.getByRole("heading", { name: "Escritório" })).toBeVisible();
  await page.getByLabel("Nome do escritório").fill("Duarte Advocacia Exemplo");
  await page.getByLabel("CNPJ ou CPF").fill("11222333000181");
  await page.locator('input[type="file"]').first().setInputFiles({
    name: "logo.png", mimeType: "image/png", buffer: PNG_1PX,
  });
  await page.getByRole("button", { name: "Criar escritório" }).click();

  await expect(page.getByRole("heading", { name: "Estante de autos" })).toBeVisible();
  await page.getByRole("button", { name: "Consultar", exact: true }).first().click();
  await page.getByLabel("Número do processo (CNJ)").fill("10023457320248260100");
  await expect(page.getByLabel("Número do processo (CNJ)")).toHaveValue("1002345-73.2024.8.26.0100");
  await page.getByRole("button", { name: "Consultar a capa" }).click();
  await expect(page.getByText("Procedimento Comum Cível").first()).toBeVisible();
  await expect(page.getByText("Marina Duarte Exemplo")).toBeVisible();
  await expect(page.getByText("Conclusos para decisão")).toBeVisible();

  await page.getByRole("button", { name: "Guardar na estante" }).click();
  await expect(page.getByRole("button", { name: "Atualizar esta capa" })).toBeVisible();

  // the double adds a movement on the third lookup -> alert pending (no SMTP)
  await page.getByRole("button", { name: "Atualizar esta capa" }).click();
  await expect(page.getByText("Juntada de petição de manifestação")).toBeVisible();
  await expect(page.getByText(/Encontrei 1 movimentação/)).toBeVisible();

  await page.getByLabel("Nota interna").fill("Cobrar manifestação do cliente");
  await page.getByRole("button", { name: "Salvar nota" }).click();
  await expect(page.getByText("Nota salva.")).toBeVisible();

  await page.getByRole("button", { name: "Voltar para a estante" }).click();
  await expect(page.getByText("Alertas aguardando envio")).toBeVisible();
  await expect(page.getByText("1002345-73.2024.8.26.0100").first()).toBeVisible();

  const csvDownload = page.waitForEvent("download");
  await page.getByRole("link", { name: "Exportar processos em CSV" }).click();
  const csv = await csvDownload;
  expect(csv.suggestedFilename()).toBe("dozra-processos.csv");

  await page.getByRole("button", { name: "Plano" }).first().click();
  await expect(page.getByText(/pagamento ainda não está configurado/i)).toBeVisible();
  await expect(page.getByText("Escritório").first()).toBeVisible();

  for (const width of [390, 768, 1366, 1440]) {
    await page.setViewportSize({ width, height: width < 800 ? 844 : 900 });
    await page.waitForTimeout(300);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `overflow em ${width}px`).toBeLessThanOrEqual(0);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: /Autos/ }).last().click();
  await expect(page.getByRole("heading", { name: "Estante de autos" })).toBeVisible();

  expect(errors).toEqual([]);
});
