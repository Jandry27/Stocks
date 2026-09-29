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
      headers: { "content-range": "0-0/1" },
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
        6,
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
