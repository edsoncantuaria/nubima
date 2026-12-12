# Dozra

Consulta procesal en la base pública DataJud/CNJ: escribo el número único CNJ, veo la carátula del expediente (clase, asunto, órgano juzgador, partes) y la hoja de actuaciones con sello de fecha, guardo el proceso en mi estante y recibo un correo cuando aparece un movimiento nuevo.

![Landing de Dozra](docs/assets/landing-1440.png)
![Carátula del proceso](docs/assets/capa-1440.png)
![Estante de expedientes](docs/assets/estante-1440.png)
<img src="docs/assets/capa-390.png" width="300" alt="Carátula en el móvil" />

## Qué hace

- Consulta real a DataJud por número CNJ: dígito de control (módulo 97) verificado, tribunal derivado del segmento J.TR (TJ*, TRF1–6, TRT1–24, TST, STJ, STF, TSE/TRE, STM/TJM), `POST api_publica_<alias>/_search` con `Authorization: APIKey`. Sin `DATAJUD_API_KEY`, la app lo avisa con claridad y no muestra datos inventados. El proceso bajo sigilo (`nivelSigilo`) muestra solo lo que el tribunal publicó.
- Estante de procesos seguidos: tabla densa, búsqueda, etiquetas propias, notas internas, archivar/quitar (modal propio), actualizar uno o todos, detección de movimiento nuevo, alerta por correo vía SMTP (sin SMTP la alerta queda visiblemente pendiente — nada fingido), exportación CSV e informe imprimible.
- Cuenta y despacho: registro/login/logout, sesión en cookie HttpOnly, contraseña con scrypt, recuperación por correo SMTP (el token nunca aparece en pantalla ni en logs), rate limit, autorización por dueño, logo del despacho con validación por magic bytes, vista previa/cambio/remoción.
- Cobro: planes con límite de procesos, checkout Mercado Pago o Stripe por entorno, 1–12 cuotas, pago parcial (pago una parte ahora y el resto después), webhooks con firma verificada, historial/recibos. Sin proveedor configurado, el checkout falla con error claro.
- Interfaz en pt-BR, inglés y español, primera persona donde habla el usuario. Cero UI nativa: selector, modal, toast, botón de archivo y popover ⓘ propios.

## Stack

React + Vite + TypeScript, Hono en Node, SQLite vía `node:sqlite`. Un proceso sirve la API y el frontend compilado.

## Cómo correrlo

```bash
npm ci
cp .env.example .env   # completa DATAJUD_API_KEY (gratis en datajud-wiki.cnj.jus.br), SMTP y pago
npm run build
npm start              # http://localhost:8787
```

Desarrollo: `npm run dev` (Vite en 5173, proxy de `/api` a 8787) y `npm start` en otra terminal.

## Configuración

Mira `.env.example` — solo nombres. `DATAJUD_API_KEY` es obligatoria para consultar; `DATAJUD_BASE_URL` cambia el host de la API. `SMTP_*` activa recuperación y alerta por correo. `STRIPE_*` / `MERCADO_PAGO_*` activan checkout y webhooks (`/api/webhooks/stripe`, `/api/webhooks/mercadopago`). `APP_URL` es la URL pública usada en correos y retornos de pago.

## Pruebas

```bash
npm run check       # typecheck + lint
npm test            # Vitest unitario + API (doble local de DataJud)
npm run test:e2e    # Playwright flujo completo, anchos 390/768/1366/1440
npm run screenshots # regenera capturas/ y docs/assets
```

Todo corre desde un clon limpio, sin secretos y sin red externa: las pruebas usan un doble local de DataJud (`scripts/mock-datajud.mjs`).

## Deploy

Cualquier host Node 24: `npm ci && npm run build && npm start` detrás de HTTPS, con el entorno anterior y volumen persistente para `data/`. `Dockerfile` y `docker-compose.yml` incluidos.

Licencia: MIT. Decisiones en `docs/decisions.md`.
