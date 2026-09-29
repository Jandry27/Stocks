import { test, expect } from "@playwright/test";
const user = {
  id: "00000000-0000-0000-0000-000000000001",
  email: "prueba@example.invalid",
  role: "authenticated",
  aud: "authenticated",
};
const item = {
  id: 1,
  name: "Arroz del campo",
  barcode: "12345678",
  price: 1.25,
  stock: 3,
  min_stock: 1,
  category_id: null,
  categories: null,
  is_active: true,
};
async function setup(page) {
  const jwt =
    [
      { alg: "HS256", typ: "JWT" },
      {
        sub: user.id,
        role: "authenticated",
        exp: Math.floor(Date.now() / 1000) + 3600,
      },
    ]
      .map((v) => Buffer.from(JSON.stringify(v)).toString("base64url"))
      .join(".") + ".test";
  await page.addInitScript(
    ({ user, jwt }) =>
      localStorage.setItem(
        "sb-rkzsbietbaldwweygbvb-auth-token",
        JSON.stringify({
          access_token: jwt,
          refresh_token: "test-only",
          expires_at: Math.floor(Date.now() / 1000) + 3600,
          expires_in: 3600,
          token_type: "bearer",
          user,
        }),
      ),
    { user, jwt },
  );
  await page.route("https://*.supabase.co/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    let data;
    if (path.includes("/auth/")) data = user;
    else if (path.endsWith("/profiles"))
      data = { id: user.id, role: "owner", is_active: true };
    else if (path.endsWith("/store_settings"))
      data = {
        id: 1,
        store_name: "Minimarket La Esquina",
        store_address: "Quito",
      };
    else if (path.endsWith("/cash_registers"))
      data = {
        id: "register-test",
        user_id: user.id,
        status: "open",
        initial_balance: 10,
        opened_at: new Date().toISOString(),
      };
    else if (path.endsWith("/products")) data = [item];
    else if (path.endsWith("/register_summary"))
      data = {
        initial: 10,
        cash_sales: 2.5,
        card_sales: 0,
        transfer_sales: 0,
        cash_refunds: 0,
        refunds: 0,
        income: 0,
        expense: 0,
        withdrawal: 0,
        expected: 12.5,
      };
    else if (
      [
        "cash_movements",
        "sale_returns",
        "suppliers",
        "purchases",
        "list_staff",
      ].some((name) => path.endsWith("/" + name))
    )
      data = [];
    else if (path.endsWith("/cost_summary"))
      data = {
        gross_margin: 0,
        cost: 0,
        inventory_value: 0,
        unknown_units: 0,
        unvalued_products: 1,
      };
    else if (path.endsWith("/categories")) data = [];
    else if (path.endsWith("/top_products")) data = [];
    else if (path.endsWith("/inventory_movements")) data = [];
    else if (path.endsWith("/sales_summary"))
      data = { count: 1, total: 2.5, cash: 2.5, card: 0, transfer: 0 };
    else if (path.endsWith("/complete_sale")) {
      const args = route.request().postDataJSON();
      data = {
        id: "sale-test",
        total: args.p_expected_total,
        items_count: args.p_items[0].quantity,
        payment_method: args.p_payment_method,
        amount_received: args.p_amount_received,
        change_due: args.p_amount_received - args.p_expected_total,
        created_at: new Date().toISOString(),
        items: [
          {
            product_id: 1,
            product_name: item.name,
            unit_price: 1.25,
            quantity: args.p_items[0].quantity,
            subtotal: args.p_expected_total,
          },
        ],
      };
    } else if (path.endsWith("/sales")) data = [];
    else throw new Error("Unexpected request " + path);
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: {
        "access-control-expose-headers": "content-range",
        "content-range": "0-0/1",
      },
      body: JSON.stringify(data),
    });
  });
}
for (const viewport of [
  { width: 1440, height: 1000 },
  { width: 390, height: 844 },
]) {
  test(`venta y comprobante ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await setup(page);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/pos");
    await expect(
      page.getByRole("heading", { name: "Punto de venta." }),
    ).toBeVisible();
    await page.getByLabel("Nombre o código del producto").fill("12345678");
    await page.getByRole("button", { name: "Buscar", exact: true }).click();
    await expect(page.locator(".basket-item")).toContainText("Arroz del campo");
    await page.getByRole("button", { name: "Sumar Arroz del campo" }).click();
    await page.screenshot({
      path: `test-results/venta-${viewport.width}.png`,
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page
      .getByRole("button", { name: "Cobrar venta", exact: true })
      .click();
    await page.getByLabel("Efectivo recibido").fill("5");
    await page
      .getByRole("button", { name: "Confirmar pago", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Venta confirmada" }),
    ).toBeVisible();
    await expect(page.locator(".receipt")).toContainText("Arroz del campo");
    await expect(page.locator(".receipt")).toContainText("2,50");
    await page
      .getByRole("button", { name: "Nueva venta", exact: true })
      .click();
    await expect(page.locator(".basket-item")).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}

test("navegación, inventario, movimientos e historial", async ({ page }) => {
  await setup(page);
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "El día en números." }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Inventario", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Inventario", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Movimientos", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText(
    "No hay movimientos registrados",
  );
  await page.getByRole("button", { name: "Cerrar", exact: true }).click();
  await page.getByRole("link", { name: "Ventas", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Historial de ventas" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Mi tienda", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Mi tienda" })).toBeVisible();
});

test("venta rechazada conserva el carrito y permite corregir", async ({
  page,
}) => {
  await setup(page);
  await page.route("**/rest/v1/rpc/complete_sale", (r) =>
    r.fulfill({
      status: 400,
      contentType: "application/json",
      body: JSON.stringify({
        code: "P0001",
        message: "Existencias insuficientes.",
      }),
    }),
  );
  await page.goto("/pos");
  await page.getByLabel("Nombre o código del producto").fill("12345678");
  await page.getByRole("button", { name: "Buscar", exact: true }).click();
  await page.getByRole("button", { name: "Cobrar venta", exact: true }).click();
  await page.getByLabel("Efectivo recibido").fill("5");
  await page
    .getByRole("button", { name: "Confirmar pago", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText(
    "Existencias insuficientes.",
  );
  await page.getByRole("button", { name: "Cerrar", exact: true }).click();
  await expect(page.locator(".basket-item")).toHaveCount(1);
  await expect(
    page.getByRole("button", { name: "Sumar Arroz del campo" }),
  ).toBeEnabled();
});

for (const width of [320, 768, 1440]) {
  test(`pantallas sin desbordamiento a ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await setup(page);
    for (const [path, title] of [
      ["/pos", "Punto de venta."],
      ["/", "El día en números."],
      ["/inventory", "Inventario"],
      ["/history", "Historial de ventas"],
      ["/cash", "Control de caja"],
      ["/settings", "Mi tienda"],
      ["/purchases", "Compras y costos"],
      ["/account", "Mi cuenta"],
    ]) {
      await page.goto(path);
      await expect(
        page.getByRole("heading", { name: title, exact: true }),
      ).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await expect(page.getByRole("navigation").getByRole("link")).toHaveCount(
        7,
      );
      await page.screenshot({
        path: `test-results/pantalla-${path.replaceAll("/", "") || "resumen"}-${width}.png`,
        fullPage: true,
      });
    }
  });
}

for (const width of [390, 1440]) {
  test(`acceso desde ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/pos");
    await expect(
      page.getByRole("heading", { name: "Bienvenido a tu tienda" }),
    ).toBeVisible();
    await expect(page.getByLabel("Correo electrónico")).toBeVisible();
    await expect(
      page.getByLabel("Contraseña", { exact: true }),
    ).toHaveAttribute("type", "password");
    await page.evaluate(() => document.fonts.ready);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: `test-results/acceso-${width}.png`,
      fullPage: true,
    });
  });
}

test("iPhone: efectivo con coma, punto e importe exacto", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setup(page);
  await page.goto("/pos");
  await page.getByLabel("Nombre o código del producto").fill("12345678");
  await page.getByRole("button", { name: "Buscar", exact: true }).click();
  await page.getByRole("button", { name: "Cobrar venta", exact: true }).click();
  const input = page.getByLabel("Efectivo recibido");
  await expect(input).toHaveAttribute("inputmode", "decimal");
  await expect(input).toHaveAttribute("type", "text");
  for (const amount of ["1,50", "1.50"]) {
    await input.fill(amount);
    await expect(page.getByRole("dialog")).toContainText("Cambio: $0,25");
    await expect(
      page.getByRole("button", { name: "Confirmar pago", exact: true }),
    ).toBeEnabled();
  }
  await input.fill("1,005");
  await expect(
    page.getByRole("button", { name: "Confirmar pago", exact: true }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "Importe exacto", exact: true })
    .click();
  await expect(input).toHaveValue("1,25");
  await input.fill("1,50");
  await page.screenshot({
    path: "test-results/cobro-coma.png",
    fullPage: true,
  });
  const request = page.waitForRequest("**/rpc/complete_sale");
  await page
    .getByRole("button", { name: "Confirmar pago", exact: true })
    .click();
  expect((await request).postDataJSON().p_amount_received).toBe(1.5);
  await expect(
    page.getByRole("heading", { name: "Venta confirmada" }),
  ).toBeVisible();
});

const receiptImage = {
  name: "comprobante.png",
  mimeType: "image/png",
  buffer: Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
    "base64",
  ),
};
test("transferencia: subida fallida, reintento sin duplicado y comprobante en historial", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setup(page);
  let uploads = 0,
    attempts = 0,
    saved = null;
  const payloads = [];
  await page.route(
    "**/storage/v1/object/transfer-receipts/**",
    async (route) => {
      uploads++;
      await route.fulfill({
        status: uploads === 1 ? 500 : 200,
        contentType: "application/json",
        body: JSON.stringify(
          uploads === 1
            ? { message: "Upload failed" }
            : { Key: "transfer-receipts/test" },
        ),
      });
    },
  );
  await page.route("**/rpc/complete_sale_with_transfer", async (route) => {
    attempts++;
    const args = route.request().postDataJSON();
    payloads.push(args);
    saved = {
      id: "transfer-test",
      total: 1.25,
      items_count: 1,
      payment_method: "transfer",
      created_at: new Date().toISOString(),
      transfer_reference: args.p_reference,
      transfer_receipt_path: args.p_receipt_path,
      items: [
        {
          product_name: item.name,
          quantity: 1,
          unit_price: 1.25,
          subtotal: 1.25,
        },
      ],
    };
    await route.fulfill({
      status: attempts === 1 ? 503 : 200,
      contentType: "application/json",
      body: JSON.stringify(attempts === 1 ? { message: "network" } : saved),
    });
  });
  await page.goto("/pos");
  await page.getByLabel("Nombre o código del producto").fill("12345678");
  await page.getByRole("button", { name: "Buscar", exact: true }).click();
  await page.getByRole("button", { name: "Cobrar venta", exact: true }).click();
  await page
    .getByRole("button", { name: "Transferencia", exact: true })
    .click();
  await page
    .getByLabel("Referencia de transferencia (opcional)")
    .fill("BANCO-456");
  await page
    .getByLabel("Comprobante del cliente (opcional)")
    .setInputFiles(receiptImage);
  await page
    .getByRole("button", { name: "Confirmar pago", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText("No se pudo subir");
  expect(attempts).toBe(0);
  await page
    .getByRole("button", { name: "Confirmar pago", exact: true })
    .click();
  await expect(
    page.getByRole("button", {
      name: "Verificar venta pendiente",
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Verificar venta pendiente", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Venta confirmada" }),
  ).toBeVisible();
  expect(uploads).toBe(2);
  expect(payloads[0]).toEqual(payloads[1]);
  expect(saved.transfer_reference).toBe("BANCO-456");
  expect(saved.transfer_receipt_path).toMatch(
    /^00000000-0000-0000-0000-000000000001\/[\da-f-]+\.png$/,
  );
  await page.route("**/rest/v1/sales?**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: {
        "access-control-expose-headers": "content-range",
        "content-range": "0-0/1",
      },
      body: JSON.stringify([saved]),
    });
  });
  await page.route("**/rpc/sale_details", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ...saved,
        payments: [{ method: "transfer", amount: 1.25 }],
        returns: [],
      }),
    }),
  );
  await page.route("**/storage/v1/object/sign/transfer-receipts/**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        signedURL: "/object/sign/transfer-receipts/test.png?token=test",
      }),
    }),
  );
  await page.getByRole("button", { name: "Nueva venta", exact: true }).click();
  await page.getByRole("link", { name: "Ventas", exact: true }).click();
  const filterRequest = page.waitForRequest(
    (r) =>
      r.url().includes("/rest/v1/sales?") &&
      new URL(r.url()).searchParams.get("sale_payments.method") ===
        "eq.transfer",
  );
  await page
    .getByRole("button", { name: "Transferencia", exact: true })
    .click();
  await filterRequest;
  await expect(page.locator(".sale-row")).toContainText("Con comprobante");
  await page.locator(".sale-row").click();
  await expect(page.getByRole("dialog")).toContainText("BANCO-456");
  await expect(
    page.getByRole("link", { name: "Abrir comprobante del cliente ↗" }),
  ).toHaveAttribute("href", /token=test/);
  await page.screenshot({
    path: "test-results/transferencia-historial.png",
    fullPage: true,
  });
});

test("historial: totales, filtro repetido y adjunto posterior sin crear una venta", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setup(page);
  const rows = [
    {
      id: "cash-sale",
      total: 2,
      payment_method: "cash",
      items_count: 1,
      created_at: new Date().toISOString(),
    },
    {
      id: "card-sale",
      total: 3,
      payment_method: "card",
      items_count: 1,
      created_at: new Date().toISOString(),
    },
    {
      id: "transfer-sale",
      total: 1.25,
      payment_method: "transfer",
      items_count: 1,
      created_at: new Date().toISOString(),
      transfer_reference: "REF-ORIGINAL",
    },
  ];
  let saleCalls = 0,
    detailsCalls = 0;
  page.on("request", (r) => {
    if (r.url().includes("/rpc/complete_sale")) saleCalls++;
  });
  await page.route("**/rpc/sales_summary", (r) =>
    r.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        count: 3,
        total: 6.25,
        cash: 2,
        card: 3,
        transfer: 1.25,
      }),
    }),
  );
  await page.route("**/rest/v1/sales?**", (r) => {
    const method = new URL(r.request().url()).searchParams
      .get("sale_payments.method")
      ?.replace("eq.", "");
    const filtered = rows.filter((s) => !method || s.payment_method === method);
    return r.fulfill({
      status: 200,
      contentType: "application/json",
      headers: {
        "access-control-expose-headers": "content-range",
        "content-range": `0-${filtered.length - 1}/${filtered.length}`,
      },
      body: JSON.stringify(filtered),
    });
  });
  await page.route("**/rpc/sale_details", (r) =>
    r.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ...rows[2],
        payments: [{ method: "transfer", amount: 1.25 }],
        returns: [],
        items: [
          {
            id: "item-test",
            product_name: item.name,
            quantity: 1,
            unit_price: 1.25,
            subtotal: 1.25,
          },
        ],
      }),
    }),
  );
  await page.route("**/storage/v1/object/transfer-receipts/**", (r) =>
    r.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ Key: "transfer-receipts/test" }),
    }),
  );
  await page.route("**/storage/v1/object/sign/transfer-receipts/**", (r) =>
    r.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        signedURL: "/object/sign/transfer-receipts/test.png?token=test",
      }),
    }),
  );
  await page.route("**/rpc/save_transfer_details", (r) => {
    detailsCalls++;
    const args = r.request().postDataJSON();
    expect(args.p_sale_id).toBe("transfer-sale");
    rows[2].transfer_receipt_path = args.p_receipt_path;
    return r.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(rows[2]),
    });
  });
  await page.goto("/history");
  await expect(page.locator(".sale-row")).toHaveCount(3);
  await expect(page.locator(".daily-payments")).toContainText("$2,00");
  await expect(page.locator(".daily-payments")).toContainText("$3,00");
  await expect(page.locator(".daily-payments")).toContainText("$1,25");
  await expect(page.locator(".history-toolbar")).toContainText("$6,25");
  await page.getByRole("button", { name: "Todas", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Transferencia", exact: true }),
  ).toBeEnabled();
  await page
    .getByRole("button", { name: "Transferencia", exact: true })
    .click();
  await expect(page.locator(".sale-row")).toHaveCount(1);
  await page
    .getByRole("button", { name: "Transferencia", exact: true })
    .click();
  await expect(page.locator(".sale-row")).toHaveCount(1);
  await expect(page.locator(".pagination")).toContainText("1 ventas");
  await page.screenshot({
    path: "test-results/historial-transferencias.png",
    fullPage: true,
  });
  await page.locator(".sale-row").click();
  await expect(
    page.getByLabel("Referencia de transferencia (opcional)"),
  ).toHaveAttribute("readonly", "");
  await page.getByLabel("Comprobante del cliente (opcional)").setInputFiles({
    name: "invalido.html",
    mimeType: "text/html",
    buffer: Buffer.from("invalid"),
  });
  await expect(page.getByRole("alert")).toContainText("Selecciona una imagen");
  await page
    .getByLabel("Comprobante del cliente (opcional)")
    .setInputFiles(receiptImage);
  await page
    .getByRole("button", {
      name: "Guardar datos de transferencia",
      exact: true,
    })
    .click();
  await expect(
    page.getByRole("link", { name: "Abrir comprobante del cliente ↗" }),
  ).toBeVisible();
  expect(detailsCalls).toBe(1);
  expect(saleCalls).toBe(0);
});

test("pago mixto en celular: reparto, cambio y comprobante", async ({
  page,
}) => {
  await setup(page);
  await page.setViewportSize({ width: 390, height: 844 });
  let payload;
  await page.route("**/rpc/complete_sale_mixed", (r) => {
    payload = r.request().postDataJSON();
    return r.fulfill({
      json: {
        id: "mixed-test",
        total: 1.25,
        items_count: 1,
        payment_method: "mixed",
        amount_received: 1,
        change_due: 0.5,
        payments: payload.p_payments,
        created_at: new Date().toISOString(),
        items: [
          {
            product_id: 1,
            product_name: item.name,
            quantity: 1,
            unit_price: 1.25,
            subtotal: 1.25,
          },
        ],
      },
    });
  });
  await page.goto("/pos");
  await page.getByLabel("Nombre o código del producto").fill("12345678");
  await page.getByRole("button", { name: "Buscar", exact: true }).click();
  await page.getByRole("button", { name: "Cobrar venta", exact: true }).click();
  await page.getByRole("button", { name: "Mixto", exact: true }).click();
  await page.getByLabel("Parte en efectivo").fill("0,50");
  await page.getByLabel("Parte en transferencia").fill("0,75");
  await page.getByLabel("Efectivo recibido").fill("1,00");
  await expect(page.getByRole("dialog")).toContainText("Cambio: $0,50");
  await page.screenshot({
    path: "test-results/pago-mixto.png",
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "Confirmar pago", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Venta confirmada" }),
  ).toBeVisible();
  expect(payload.p_payments).toEqual([
    { method: "cash", amount: 0.5 },
    { method: "transfer", amount: 0.75 },
  ]);
  await expect(page.locator(".receipt")).toContainText("Transferencia: $0,75");
});
test("gasto con respuesta incierta se recupera tras recargar sin duplicarse", async ({
  page,
}) => {
  await setup(page);
  let calls = [];
  await page.route("**/rpc/record_cash_movement", (r) => {
    calls.push(r.request().postDataJSON());
    return r.fulfill({
      status: calls.length === 1 ? 503 : 200,
      json: calls.length === 1 ? { message: "network" } : { id: "movement-1" },
    });
  });
  await page.goto("/cash");
  await page.getByLabel("Importe", { exact: true }).fill("1,50");
  await page.getByLabel("Motivo", { exact: true }).fill("Material de limpieza");
  await page.getByRole("button", { name: "Registrar movimiento" }).click();
  await expect(
    page.getByRole("button", { name: "Verificar movimiento" }),
  ).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Verificar movimiento" }).click();
  await expect(
    page.getByRole("button", { name: "Registrar movimiento" }),
  ).toBeVisible();
  expect(calls).toHaveLength(2);
  expect(calls[0]).toEqual(calls[1]);
  expect(calls[0].p_amount).toBe(1.5);
});
test("compra recibida conserva cantidades y costo con coma", async ({
  page,
}) => {
  await setup(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/rest/v1/suppliers?**", (r) =>
    r.fulfill({
      json: [{ id: "supplier-1", name: "Distribuidora de prueba" }],
    }),
  );
  let payload;
  await page.route("**/rpc/receive_purchase", (r) => {
    payload = r.request().postDataJSON();
    return r.fulfill({ json: { id: "purchase-1" } });
  });
  await page.goto("/purchases");
  await page
    .getByRole("combobox", { name: "Proveedor", exact: true })
    .selectOption("supplier-1");
  await page
    .getByRole("combobox", { name: "Producto 1", exact: true })
    .selectOption("1");
  await page.getByLabel("Cantidad", { exact: true }).fill("4");
  await page.getByLabel("Costo por unidad", { exact: true }).fill("0,85");
  await page.screenshot({
    path: "test-results/compra-mobile.png",
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "Confirmar recepción de compra" })
    .click();
  await expect(page.getByRole("status")).toContainText("Compra registrada");
  expect(payload.p_items).toEqual([
    { product_id: 1, quantity: 4, unit_cost: 0.85 },
  ]);
  expect(payload.p_payment_source).toBe("external");
});
test("importación Excel real con vista previa y bloqueo de CSV duplicado", async ({
  page,
}) => {
  await setup(page);
  let payload;
  await page.route("**/rpc/import_products", (r) => {
    payload = r.request().postDataJSON();
    return r.fulfill({ json: { count: 1 } });
  });
  await page.goto("/settings");
  await page
    .getByRole("button", { name: "Importar productos", exact: true })
    .click();
  await page.getByLabel("Archivo de productos").setInputFiles({
    name: "duplicados.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("codigo;nombre;precio\n12345678;Repetido;1,50\n"),
  });
  await expect(page.getByRole("alert")).toContainText("ya existe");
  await expect(
    page.getByRole("button", { name: "Confirmar importación" }),
  ).toBeDisabled();
  await page
    .getByLabel("Archivo de productos")
    .setInputFiles("tests/fixtures/catalogo.xlsx");
  await expect(
    page.getByRole("heading", { name: "Vista previa · 1 productos válidos" }),
  ).toBeVisible();
  await expect(page.locator(".data-table")).toContainText("001234");
  await page.getByRole("button", { name: "Confirmar importación" }).click();
  await expect(page.getByRole("status")).toContainText(
    "1 productos importados",
  );
  expect(payload.p_rows[0].unit_cost).toBe(1.25);
});
test("devolución parcial selecciona productos, medio y motivo", async ({
  page,
}) => {
  await setup(page);
  const sale = {
    id: "sale-return",
    status: "completed",
    total: 2.5,
    items_count: 2,
    payment_method: "cash",
    created_at: new Date().toISOString(),
    items: [
      {
        id: "line-1",
        product_id: 1,
        product_name: item.name,
        quantity: 2,
        returned_quantity: 0,
        unit_price: 1.25,
        subtotal: 2.5,
      },
    ],
    payments: [{ method: "cash", amount: 2.5, refunded_amount: 0 }],
    returns: [],
  };
  let payload;
  await page.route("**/rest/v1/sales?**", (r) => r.fulfill({ json: [sale] }));
  await page.route("**/rpc/sale_details", (r) => r.fulfill({ json: sale }));
  await page.route("**/rpc/refund_sale", (r) => {
    payload = r.request().postDataJSON();
    return r.fulfill({ json: { id: "return-1" } });
  });
  await page.goto("/history");
  await page.locator(".sale-row").click();
  await page.getByRole("button", { name: "Devolver o anular venta" }).click();
  await page.getByLabel("Cantidad a devolver de Arroz del campo").fill("1");
  await page.getByLabel("Motivo de la corrección").fill("Producto equivocado");
  await page
    .getByLabel("Confirmo la devolución del dinero", { exact: false })
    .check();
  await page.getByRole("button", { name: "Confirmar corrección" }).click();
  await expect(
    page.getByRole("button", { name: "Devolver o anular venta" }),
  ).toBeVisible();
  expect(payload.p_items).toEqual([
    { sale_item_id: "line-1", quantity: 1, restock: true },
  ]);
  expect(payload.p_payments).toEqual([{ method: "cash", amount: 1.25 }]);
});
test("alta de cajero recupera errores corregibles y cambio de contraseña propio", async ({
  page,
}) => {
  await setup(page);
  let attempts = 0;
  await page.route("**/functions/v1/manage-cashiers", (r) => {
    attempts++;
    return r.fulfill({
      status: attempts === 1 ? 409 : 200,
      json:
        attempts === 1
          ? { error: "Este correo ya pertenece a un usuario." }
          : {
              id: "new-cashier",
              email: "cajero@example.invalid",
              name: "Cajero demo",
            },
    });
  });
  await page.goto("/settings");
  await page.getByRole("button", { name: "Cajeros", exact: true }).click();
  await page.getByLabel("Nombre del cajero").fill("Cajero demo");
  await page.getByLabel("Correo del cajero").fill("cajero@example.invalid");
  await page
    .getByLabel("Contraseña inicial del cajero")
    .fill("SoloPruebas-12345");
  await page.getByRole("button", { name: "Crear cajero", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("ya pertenece");
  await expect(page.getByLabel("Correo del cajero")).toBeEnabled();
  await page.getByRole("button", { name: "Crear cajero", exact: true }).click();
  await expect(
    page.getByText("Cuenta creada: cajero@example.invalid"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Ocultar contraseña" }).click();
  await page.getByRole("link", { name: "Mi cuenta", exact: true }).click();
  await page
    .getByLabel("Nueva contraseña", { exact: true })
    .fill("NuevaSoloPrueba-123");
  await page.getByLabel("Repetir nueva contraseña").fill("NuevaSoloPrueba-123");
  await page.getByRole("button", { name: "Actualizar contraseña" }).click();
  await expect(page.getByRole("status")).toContainText(
    "Contraseña actualizada",
  );
});

test("costo pendiente se verifica con el mismo intento tras recargar", async ({
  page,
}) => {
  await setup(page);
  const calls = [];
  await page.route("**/rpc/set_product_cost", (r) => {
    calls.push(r.request().postDataJSON());
    return r.fulfill({
      status: calls.length === 1 ? 503 : 200,
      json: calls.length === 1 ? { message: "network" } : { id: "cost-change" },
    });
  });
  await page.goto("/purchases");
  await page.getByRole("button", { name: "Costos y margen" }).click();
  await page
    .getByRole("combobox", { name: "Producto para costo" })
    .selectOption("1");
  await page.getByLabel("Costo unitario actual").fill("0,85");
  await page.getByLabel("Motivo del costo").fill("Factura inicial");
  await page.getByRole("button", { name: "Guardar costo" }).click();
  await expect(
    page.getByRole("button", { name: "Verificar costo" }),
  ).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Costos y margen" }).click();
  await page.getByRole("button", { name: "Verificar costo" }).click();
  await expect(page.getByRole("status")).toContainText("Costo actualizado");
  expect(calls).toHaveLength(2);
  expect(calls[0]).toEqual(calls[1]);
});
