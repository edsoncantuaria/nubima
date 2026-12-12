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
  await expect(page.getByRole("heading", { name: /guardo a capa na minha estante/i })).toBeVisible();
  await expect(page.getByText("Capa de exemplo, dados fictícios")).toBeVisible();

  await page.getByRole("button", { name: "Consultar meu primeiro processo" }).click();
  await page.getByLabel("Meu nome").fill("Advogada Exemplo");
  await page.getByLabel("Meu e-mail").fill("e2e@dozra.example.com");
  await page.getByLabel("Minha senha").fill("senha-forte-123");
  await page.getByRole("button", { name: "Criar minha conta" }).click();

  await expect(page.getByRole("heading", { name: "Meu escritório" })).toBeVisible();
  await page.getByLabel("Nome do meu escritório").fill("Duarte Advocacia Exemplo");
  await page.getByLabel("Meu CNPJ ou CPF").fill("11222333000181");
  await page.locator('input[type="file"]').first().setInputFiles({
    name: "logo.png", mimeType: "image/png", buffer: PNG_1PX,
  });
  await page.getByRole("button", { name: "Criar meu escritório" }).click();

  await expect(page.getByRole("heading", { name: "Minha estante de autos" })).toBeVisible();
  await page.getByRole("button", { name: "Consultar", exact: true }).first().click();
  await page.getByLabel("Número do processo (CNJ)").fill("10023457320248260100");
  await expect(page.getByLabel("Número do processo (CNJ)")).toHaveValue("1002345-73.2024.8.26.0100");
  await page.getByRole("button", { name: "Consultar a capa" }).click();
  await expect(page.getByText("Procedimento Comum Cível").first()).toBeVisible();
  await expect(page.getByText("Marina Duarte Exemplo")).toBeVisible();
  await expect(page.getByText("Conclusos para decisão")).toBeVisible();

  await page.getByRole("button", { name: "Guardar na minha estante" }).click();
  await expect(page.getByRole("button", { name: "Atualizar esta capa" })).toBeVisible();

  // the double adds a movement on the third lookup -> alert pending (no SMTP)
  await page.getByRole("button", { name: "Atualizar esta capa" }).click();
  await expect(page.getByText("Juntada de petição de manifestação")).toBeVisible();
  await expect(page.getByText(/Encontrei 1 movimentação/)).toBeVisible();

  await page.getByLabel("Minha nota interna").fill("Cobrar manifestação do cliente");
  await page.getByRole("button", { name: "Salvar minha nota" }).click();
  await expect(page.getByText("Minha nota está salva.")).toBeVisible();

  await page.getByRole("button", { name: "Voltar para minha estante" }).click();
  await expect(page.getByText("Alertas aguardando envio")).toBeVisible();
  await expect(page.getByText("1002345-73.2024.8.26.0100").first()).toBeVisible();

  const csvDownload = page.waitForEvent("download");
  await page.getByRole("link", { name: "Exportar meus processos em CSV" }).click();
  const csv = await csvDownload;
  expect(csv.suggestedFilename()).toBe("dozra-processos.csv");

  await page.getByRole("button", { name: "Meu plano" }).first().click();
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
  await page.getByRole("button", { name: /Meus autos/ }).last().click();
  await expect(page.getByRole("heading", { name: "Minha estante de autos" })).toBeVisible();

  expect(errors).toEqual([]);
});
