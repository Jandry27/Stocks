import { execFileSync, execFile } from "node:child_process";
import { promisify } from "node:util";
import assert from "node:assert/strict";
const binary = process.env.PSQL_BIN || "psql";
const args = [
  "-h",
  "127.0.0.1",
  "-p",
  "55439",
  "-d",
  "postgres",
  "-v",
  "ON_ERROR_STOP=1",
  "-At",
];
const sql = (query) =>
  execFileSync(binary, [...args, "-c", query], { encoding: "utf8" }).trim();
const asyncSql = promisify(execFile);
const owner = "00000000-0000-0000-0000-000000000001",
  cashier = "00000000-0000-0000-0000-000000000002";
try {
  sql(
    `INSERT INTO public.profiles(id,role) VALUES ('${owner}','owner'),('${cashier}','cashier'); INSERT INTO public.products(id,barcode,name,price,stock) VALUES(990001,'CONCURRENCY-TEST','Última unidad',1,1);`,
  );
  const registers = [owner, cashier].map((id) =>
    sql(
      `SELECT set_config('request.jwt.claim.sub','${id}',false); SELECT public.open_register(0)->>'id';`,
    )
      .split("\n")
      .at(-1),
  );
  const results = await Promise.allSettled(
    [owner, cashier].map((id, i) =>
      asyncSql(binary, [
        ...args,
        "-c",
        `BEGIN; SELECT set_config('request.jwt.claim.sub','${id}',true); SET LOCAL ROLE authenticated; SELECT public.complete_sale('${i ? "30000000-0000-0000-0000-000000000002" : "30000000-0000-0000-0000-000000000001"}','${registers[i]}','[{"product_id":990001,"quantity":1,"unit_price":1}]','card',null,1); COMMIT;`,
      ]),
    ),
  );
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  const failure = results.find((r) => r.status === "rejected");
  assert.match(failure.reason.stderr, /Existencias insuficientes/);
  assert.equal(sql("SELECT stock FROM public.products WHERE id=990001;"), "0");
  assert.equal(
    sql("SELECT count(*) FROM public.sale_items WHERE product_id=990001;"),
    "1",
  );
  console.log(
    "PASS: dos cajas compiten por la última unidad; una sola venta confirmada, stock cero.",
  );
} finally {
  sql(
    `DELETE FROM public.inventory_movements WHERE product_id=990001; DELETE FROM public.sales WHERE user_id IN ('${owner}','${cashier}'); DELETE FROM public.products WHERE id=990001; DELETE FROM public.cash_registers WHERE user_id IN ('${owner}','${cashier}'); DELETE FROM public.profiles WHERE id IN ('${owner}','${cashier}');`,
  );
}
