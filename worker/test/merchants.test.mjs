import { test } from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { handleMerchant } from "../src/merchants.js";
import { handleApi } from "../src/api.js";

const host = "farmerbillsprovisions.com";
const env = { MERCHANT_PREVIEW: "0", MERCHANT_LIMITER: { limit: async () => ({ success: true }) },
  SITE_ORIGIN: "https://game.example", FARMER_BILLS_SHOP: "example.myshopify.com", FARMER_BILLS_TOKEN: "fixture-only" };
const gid = "gid://shopify/ProductVariant/123";
const price = amount => ({ amount, currencyCode: "USD" });
const variant = { id: gid, title: "Default Title", availableForSale: true, quantityAvailable: 3, price: price("18.95"),
  compareAtPrice: price("20"), image: { url: "https://cdn.shopify.com/s/files/1/photo.jpg?v=42" } };
const data = (variants = [variant], pageInfo = {}) => ({ shop: { primaryDomain: { host } }, collection: { description: "Fresh delivery",
  products: { pageInfo, nodes: [{ title: "Datil", handle: "datil", variants: { nodes: variants, pageInfo: {} } }] } } });
const cart = { checkoutUrl: "https://" + host + "/cart/c/test?key=example",
  lines: { nodes: [{ quantity: 2, merchandise: { id: gid } }] },
  cost: { subtotalAmount: price("37.9"), totalAmount: price("33.00") } };
const lines = [{ id: "123", quantity: 2, price: 1895 }];
const route = (action, payload, extra = {}) => {
  const url = new URL("/api/merchants/farmer-bills/" + action, env.SITE_ORIGIN);
  const req = new Request(url, { method: payload ? "POST" : "GET",
    headers: { origin: env.SITE_ORIGIN, "content-type": "application/json", "cf-connecting-ip": "192.0.2.1", ...extra },
    body: payload && JSON.stringify(payload) });
  return [req, url];
};
const call = (send, action = "catalog", payload, cache, config = env) => {
  const [req, url] = route(action, payload);
  return handleMerchant(req, config, url, send, cache);
};
const answer = value => Response.json({ data: value });
const reply = (over = {}) => answer({ cartCreate: { cart, userErrors: [], warnings: [], ...over } });

test("merchant API routes only registered shops, validates origin and fails closed on partial configuration", async () => {
  const [req, url] = route("catalog");
  assert.deepEqual(await (await handleApi(req, {}, url)).json(), { connected: false, demo: true });
  assert.equal((await handleApi(req, env, new URL("/api/merchants/other/catalog", url))).status, 404);
  assert.equal((await handleApi(req, { ...env, FARMER_BILLS_TOKEN: "" }, url)).status, 503);
  assert.equal((await handleApi(req, { ...env, FARMER_BILLS_SHOP: "other.example" }, url)).status, 503);
  assert.equal((await handleApi(req, { ...env, MERCHANT_LIMITER: { limit: () => ({ success: false }) } }, url)).status, 429);
  const [post, path] = route("cart", { lines }, { origin: "https://other.example" });
  assert.equal((await handleApi(post, env, path)).status, 403);
  assert.equal((await handleApi(req, env, path)).status, 405);
});

test("each deployed merchant limiter has its own namespace and enforces 30 requests per minute", () => {
  const ids = new Set();
  for (const target of ["production", "staging"]) {
    const source = readFileSync(new URL("../../wrangler." + target + ".jsonc", import.meta.url), "utf8");
    const config = JSON.parse(source.replace(/^\s*\/\/.*$/gm, ""));
    const limits = config.ratelimits.filter(binding => binding.name === "MERCHANT_LIMITER");
    assert.equal(limits.length, 1);
    assert.deepEqual(limits[0].simple, { limit: 30, period: 60 });
    assert.match(limits[0].namespace_id, /^\d+$/);
    assert.equal(config.ratelimits.filter(binding => binding.namespace_id === limits[0].namespace_id).length, 1);
    ids.add(limits[0].namespace_id);
  }
  assert.equal(ids.size, 2);
});

test("live access requires explicit activation, both credentials and a working rate limiter", async () => {
  let calls = 0;
  const send = () => { calls++; return answer(data()); };
  for (const flag of [undefined, "1", "", "false"]) {
    const config = { ...env, MERCHANT_PREVIEW: flag };
    assert.deepEqual(await (await call(send, "catalog", null, null, config)).json(), { connected: false, demo: true });
    assert.equal((await call(send, "cart", { lines }, null, config)).status, 403);
  }
  for (const missing of [{ FARMER_BILLS_SHOP: "", FARMER_BILLS_TOKEN: "" }, { FARMER_BILLS_SHOP: "" },
    { FARMER_BILLS_TOKEN: "" }, { MERCHANT_LIMITER: undefined }, { MERCHANT_LIMITER: { limit: async () => { throw Error("offline"); } } }]) {
    for (const action of ["catalog", "cart", "image/123"]) {
      const response = await call(send, action, action === "cart" ? { lines } : null, null, { ...env, ...missing });
      assert.equal(response.status, 503);
      assert.equal((await response.json()).url, undefined);
    }
  }
  const keys = [], config = { ...env, MERCHANT_LIMITER: { limit: ({ key }) => { keys.push(key); return { success: false }; } } };
  assert.equal((await call(send, "catalog", null, null, config)).status, 429);
  assert.equal((await call(send, "cart", { lines }, null, config)).status, 429);
  assert.deepEqual(keys, ["read:192.0.2.1", "cart:192.0.2.1"]);
  assert.equal(calls, 0);
});

test("US catalog pagination, private request headers, stock bands, sale and photo allowlist", async () => {
  const calls = [];
  const response = await call((url, opts) => {
    calls.push({ url, ...opts });
    return answer(calls.length === 1 ? data([variant], { hasNextPage: true, endCursor: "cursor" }) :
      data([{ ...variant, id: gid + "4", availableForSale: false, image: { url: "https://other.example/file" } },
        { ...variant, id: gid + "5", currentlyNotInStock: true }, { ...variant, id: gid + "6", quantityAvailable: null }]));
  });
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, "https://example.myshopify.com/api/2026-10/graphql.json");
  assert.equal(calls[0].headers["Shopify-Storefront-Buyer-IP"], "192.0.2.1");
  assert.equal(calls[0].headers["Shopify-Storefront-Private-Token"], env.FARMER_BILLS_TOKEN);
  assert.deepEqual(JSON.parse(calls[1].body).variables, { handle: "ooga-booga-land", after: "cursor" });
  const body = await response.text();
  assert.doesNotMatch(body, /fixture-only|quantityAvailable|myshopify|cdn.shopify/);
  const { items } = JSON.parse(body);
  assert.deepEqual(items.map(i => i.stock), ["low", "out", "backorder", "available"]);
  assert.equal(items[0].price, 1895);
  assert.equal(items[0].compare, 2000);
  assert.equal(items[0].image, "/api/merchants/farmer-bills/image/123?v=42");
  assert.equal(items[1].image, null);
});

test("catalog cache is bypassed on cart creation, discounts and exact lines come from Shopify", async () => {
  const calls = [], entries = new Map();
  const cache = { match: k => entries.get(k.url)?.clone(), put: async (k, r) => entries.set(k.url, r) };
  const send = (_, opts) => {
    const request = JSON.parse(opts.body);
    calls.push(request);
    return request.query.includes("cartCreate") ? reply() : answer(data());
  };
  await call(send, "catalog", null, cache);
  await call(send, "catalog", null, cache);
  assert.equal(calls.length, 1);
  const response = await call(send, "cart", { lines }, cache);
  assert.equal(calls.length, 3);
  assert.deepEqual(calls[2].variables.lines, [{ merchandiseId: gid, quantity: 2 }]);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), { url: cart.checkoutUrl, subtotal: 3790, total: 3300 });
});

test("cart rejects malformed, duplicate and oversized lines before Shopify", async () => {
  let count = 0;
  for (const bad of [[], [null], [...lines, ...lines], [{ ...lines[0], quantity: 5 }], [{ ...lines[0], quantity: 0.1 }],
    [{ ...lines[0], id: "not-a-variant" }], [{ ...lines[0], id: "1".repeat(2050) }]]) {
    assert.equal((await call(() => { count++; }, "cart", { lines: bad })).status, 400);
  }
  assert.equal(count, 0);
});

test("cart blocks stale prices, unlisted goods, unavailable items, partial fulfillment, warnings and unsafe redirects", async () => {
  for (const products of [[], [{ ...variant, price: price("21") }], [{ ...variant, availableForSale: false }]]) {
    let calls = 0;
    const r = await call(() => { calls++; return answer(data(products)); }, "cart", { lines });
    assert.equal(r.status, 200);
    assert.deepEqual(await r.json(), { changed: true });
    assert.equal(calls, 1);
  }
  for (const result of [{ warnings: [{}] }, { userErrors: [{}] }, { cart: { ...cart, lines: { nodes: [] } } },
    { cart: { ...cart, checkoutUrl: "https://other.example/cart/c/test" } }]) {
    const r = await call((url, opts) => opts.body.includes("cartCreate") ? reply(result) : answer(data()), "cart", { lines });
    const unsafe = result.cart?.checkoutUrl?.includes("other.example");
    assert.equal(r.status, unsafe ? 503 : 200);
    assert.deepEqual(await r.json(), unsafe ? { error: "unavailable" } : { changed: true });
  }
});

test("shop mismatch, upstream errors and non-USD fail without returning merchant data", async () => {
  for (const value of [{ ...data(), shop: { primaryDomain: { host: "wrong.example" } } }, { collection: null },
    data([{ ...variant, price: { amount: "21", currencyCode: "CAD" } }])]) {
    assert.equal((await call(() => answer(value))).status, 503);
  }
  const error = await call(() => Response.json({ errors: [{ message: "private reason" }] }));
  assert.deepEqual(await error.json(), { error: "unavailable" });
});

test("photo proxy sends no Shopify token to the image origin and refuses active content", async () => {
  let sent;
  const r = await call((url, opts) => {
    if (opts.method === "POST") return answer(data());
    sent = opts;
    return new Response("html", { headers: { "content-type": "text/html" } });
  }, "image/123");
  assert.equal(r.status, 502);
  assert.equal(sent.headers, undefined);
  assert.equal(sent.redirect, "error");
});


test("staging can demonstrate the full collection without contacting Shopify or permitting cart writes", async () => {
  const preview = { ...env, MERCHANT_PREVIEW: "1" };
  let calls = 0;
  const send = () => { calls++; };
  assert.deepEqual(await (await call(send, "catalog", null, null, preview)).json(), { connected: false, demo: true });
  assert.equal((await call(send, "cart", { lines }, null, preview)).status, 403);
  assert.equal((await call(send, "image/123", null, null, preview)).status, 403);
  assert.equal(calls, 0);
});
