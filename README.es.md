# Nubima

Agenda de procesos y plazos del despacho sobre la base pública DataJud/CNJ de Brasil: consulta por número único, carátula y trámites, vínculo con el cliente del despacho, plazos creados a partir de un movimiento nuevo, alertas, cobro y exportaciones.

![Landing con ejemplo interactivo](docs/assets/landing-prova-1440.png)
![Agenda: procesos seguidos y detalle](docs/assets/sistema-1440.png)
![Línea de tiempo de los trámites](docs/assets/andamento-1440.png)
<img src="docs/assets/detalhe-390.png" width="260" alt="Detalle del proceso en el móvil" />

## Qué hace

- **Consulta**: número CNJ con dígito verificador (módulo 97) y tribunal derivado del segmento J.TR, validados antes de cualquier llamada. Lo escrito no se pierde ante un error. La carátula muestra clase, asuntos, órgano judicial, partes, sigilo y trámites. Un proceso con sigilo muestra solo lo que el tribunal publicó.
- **Agenda**: procesos a la izquierda (cliente con foto, CNJ, tribunal, último movimiento, próximo plazo), detalle a la derecha (carátula compacta, plazos del proceso, línea de tiempo vertical). Búsqueda y filtros por cliente, tribunal, etiqueta y situación; archivar, reactivar, quitar seguimiento (con confirmación).
- **Clientes**: registro con foto (validada por magic bytes), contacto, documento y observaciones; cada proceso se vincula a un cliente, visible en la agenda, el detalle, el CSV y el informe.
- **Plazos**: crear (manual, desde un alerta o un movimiento), reprogramar, concluir, cancelar (reversible), reabrir, eliminar. Calendario propio; fecha pasada bloqueada.
- **Alertas**: actualizar uno o todos detecta movimientos nuevos. El correo sale por SMTP si está configurado; sin SMTP el alerta queda pendiente y visible, nunca simulado. Un alerta puede resolverse, reabrirse o convertirse en plazo.
- **Cobro**: los planes limitan los procesos seguidos (bloqueo con camino de mejora). Checkout Mercado Pago o Stripe por entorno, 1-12 cuotas, pago parcial, webhooks firmados e idempotentes, recibo de la parte pagada con el saldo abierto, cancelación de un cobro pendiente o parcial conservando lo pagado y los recibos.
- **Exportaciones**: CSV de procesos, informe imprimible y copia JSON completa (clientes, procesos, plazos, alertas, cobro).
- **Cuenta**: registro/acceso, cookie HttpOnly (Secure en HTTPS), scrypt, recuperación por SMTP, límite de intentos, aislamiento por titular, logo del despacho.
- pt-BR, inglés y español (selector por bandera), texto neutro, sin interfaz nativa del navegador (combobox, calendario, modal, menú, toast, tooltip y botón de archivo propios).

## Límites declarados

- DataJud exige una clave gratuita (`DATAJUD_API_KEY`). Sin ella la consulta falla con un aviso visible y **no se inventa ningún dato**.
- Solo aparece lo que devuelve la base pública; el sigilo sigue a la fuente.
- El alerta por correo depende de SMTP. El pago depende de las claves del proveedor.

## Ejecutar

```bash
npm ci
cp .env.example .env   # DATAJUD_API_KEY, SMTP_*, STRIPE_* / MERCADO_PAGO_*
npm run build
npm start              # http://localhost:8787
```

Desarrollo: `npm run dev` (Vite) más `npm start`.

## Entorno

Solo nombres, ver `.env.example`: `PORT`, `APP_URL`, `NUBIMA_DB` (`DOZRA_DB` sigue aceptada), `DATAJUD_API_KEY`, `DATAJUD_BASE_URL`, `SMTP_HOST/PORT/USER/PASS/FROM`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `MERCADO_PAGO_ACCESS_TOKEN`, `MERCADO_PAGO_WEBHOOK_SECRET`. Webhooks: `/api/webhooks/stripe`, `/api/webhooks/mercadopago`. El doble de DataJud en `scripts/mock-datajud.mjs` solo corre en pruebas y capturas, nunca por defecto.

Producción: HTTPS tras un proxy (la cookie recibe `Secure`), volumen persistente para `data/` (Dockerfile y compose incluidos), claves solo por entorno.

## Validación

```bash
npm run check       # tsc + eslint
npm test            # Vitest: núcleo (CNJ módulo 97) + API + dominio
npm run test:e2e    # Playwright: recorrido completo con datos creados, axe, 390 px
npm run screenshots # regenera docs/assets
```

Todo corre en un clon limpio, sin secretos ni red (dobles locales de DataJud y Stripe).

## Créditos

Iconos: lucide-react (ISC). Banderas: flag-icons (MIT). Fuentes embebidas de @fontsource-variable: Noto Serif, Noto Sans, Noto Sans Mono (SIL OFL). No se usa ninguna foto de banco de imágenes. Ver `docs/decisions.md`. Licencia: MIT.
