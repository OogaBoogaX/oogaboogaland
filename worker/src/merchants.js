// Public storefronts. Only configured merchants and their published collection are reachable.
// No customer account, order, payment, Admin API or arbitrary GraphQL endpoint.
import { allowed, clientIp, fromSite, json } from "./http.js";

const registry = new Map([
  ["farmer-bills", { prefix: "FARMER_BILLS", domain: "farmerbillsprovisions.com", capacity: 4 }]
]);
const VERSION = "2026-10";
const catalogQuery = `query Shelf($handle: String!, $after: String) @inContext(country: US) {
  shop { primaryDomain { host } }
  collection(handle: $handle) {
    description
    products(first: 20, after: $after, sortKey: COLLECTION_DEFAULT) {
      pageInfo { hasNextPage endCursor }
      nodes {
        title handle description requiresSellingPlan
        variants(first: 32) {
          pageInfo { hasNextPage }
          nodes {
            id title availableForSale quantityAvailable currentlyNotInStock
            price { amount currencyCode }
            compareAtPrice { amount currencyCode }
            image { url(transform: {maxWidth: 480, maxHeight: 480, preferredContentType: JPG}) }
          }
        }
      }
    }
  }
}`;
const cartQuery = `mutation Pack($lines: [CartLineInput!]!) @inContext(country: US) {
  cartCreate(input: {lines: $lines, buyerIdentity: {countryCode: US}}) {
    userErrors { code }
    warnings { code }
    cart {
      checkoutUrl
      cost { subtotalAmount { amount currencyCode } totalAmount { amount currencyCode } }
      lines(first: 20) { nodes { quantity merchandise { ... on ProductVariant { id } } } }
    }
  }
}`;

const failure = (error, status = 503) => json({ error }, status);
const short = (s, n) => String(s || "").replace(/\s+/g, " ").trim().slice(0, n);
const cents = m => {
  if (m?.currencyCode !== "USD" || !/^\d{1,9}(\.\d{1,2}0*)?$/.test(m.amount)) throw Error("Unsupported price");
  return Math.round(Number(m.amount) * 100);
};
const gid = id => "gid://shopify/ProductVariant/" + id;
const variantId = value => {
  const id = /^gid:\/\/shopify\/ProductVariant\/(\d{1,20})$/.exec(value)?.[1];
  if (!id) throw Error("Invalid variant");
  return id;
};
const safeUrl = (value, hosts, path) => {
  const u = new URL(value);
  if (u.protocol !== "https:" || u.port || u.username || u.password || !hosts.includes(u.hostname) || !path.test(u.pathname)) throw Error("Unexpected URL");
  return u.href;
};

// Request only published products. Keep raw counts and CDN locations inside the Worker.
const readCollection = async (config, query) => {
  const items = [], ids = new Set();
  let after = null, message = "";
  for (let page = 0; page < 5; page++) {
    const { collection, shop } = await query(catalogQuery, { handle: config.handle, after });
    if (![config.domain, "www." + config.domain].includes(shop.primaryDomain.host)) throw Error("Wrong merchant");
    if (!collection) throw Error("Unpublished collection");
    message = short(collection.description, 150);
    for (const product of collection.products.nodes) {
      if (product.requiresSellingPlan) continue;
      if (product.variants.pageInfo.hasNextPage) throw Error("Too many variants");
      for (const v of product.variants.nodes) {
        const id = variantId(v.id);
        if (ids.has(id)) continue;
        if (items.length >= 250) throw Error("Collection too large");
        ids.add(id);
        const price = cents(v.price), compare = v.compareAtPrice ? cents(v.compareAtPrice) : 0;
        const stock = !v.availableForSale ? "out" : v.currentlyNotInStock ? "backorder" :
          v.quantityAvailable > 0 && v.quantityAvailable <= 5 ? "low" : "available";
        let image = null;
        if (v.image?.url) {
          try { image = safeUrl(v.image.url, ["cdn.shopify.com", config.domain, config.shop], /^\/(s\/files|cdn\/shop)\//); }
          catch { /* An unknown image host never prevents shopping. */ }
        }
        items.push({ id, name: short(product.title, 100), option: v.title === "Default Title" ? "" : short(v.title, 70),
          handle: product.handle, note: short(product.description, 240), price, compare: compare > price ? compare : null, stock, image });
      }
    }
    const info = collection.products.pageInfo;
    if (!info.hasNextPage) return { items, message, updated: Date.now() };
    after = info.endCursor;
    if (!after) break;
  }
  throw Error("Collection too large");
};

const linesOf = async (request, capacity) => {
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json" || !request.body ||
      Number(request.headers.get("content-length")) > 2048) return null;
  const reader = request.body.getReader(), decoder = new TextDecoder();
  let body = "", size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if ((size += value.byteLength) > 2048) { await reader.cancel(); return null; }
    body += decoder.decode(value, { stream: true });
  }
  let lines;
  try { lines = JSON.parse(body + decoder.decode()).lines; } catch { return null; }
  if (!Array.isArray(lines) || !lines.length || lines.length > capacity) return null;
  const ids = new Set();
  let total = 0;
  for (const l of lines) {
    if (typeof l?.id !== "string" || !/^\d{1,20}$/.test(l.id) || ids.has(l.id) ||
        !Number.isSafeInteger(l.price) || l.price < 0 || !Number.isInteger(l.quantity) || l.quantity < 1) return null;
    ids.add(l.id);
    total += l.quantity;
  }
  return total <= capacity ? lines : null;
};

// A valid review may require the shopper to repack. In that case never return a checkout URL.
const checkout = async (config, lines, catalog, query) => {
  for (const line of lines) {
    const item = catalog.items.find(v => v.id === line.id);
    if (!item || item.stock === "out" || item.price !== line.price) return json({ changed: true });
  }
  const input = lines.map(l => ({ merchandiseId: gid(l.id), quantity: l.quantity }));
  const { cartCreate } = await query(cartQuery, { lines: input });
  const { cart, userErrors, warnings } = cartCreate;
  if (!cart || userErrors.length || warnings.length) return json({ changed: true });
  const actual = cart.lines.nodes;
  if (actual.length !== input.length || !input.every(l => actual.some(a =>
    a.quantity === l.quantity && a.merchandise.id === l.merchandiseId))) return json({ changed: true });
  const url = safeUrl(cart.checkoutUrl, [config.shop, config.domain, "www." + config.domain, "checkout." + config.domain],
    /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:cart\/c|checkouts?)\//i);
  return json({ url, subtotal: cents(cart.cost.subtotalAmount), total: cents(cart.cost.totalAmount) });
};

export const handleMerchant = async (request, env, url, send = fetch, cache = globalThis.caches?.default) => {
  const match = /^\/api\/merchants\/([a-z0-9-]+)\/(catalog|cart|image\/(\d{1,20}))$/.exec(url.pathname);
  const merchant = match && registry.get(match[1]);
  if (!merchant) return failure("unknown", 404);
  const [, slug, action, photo] = match, cart = action === "cart";
  if (request.method !== (cart ? "POST" : "GET")) return failure("method", 405);
  if (cart && !fromSite(request, env.SITE_ORIGIN)) return failure("forbidden", 403);
  if (env.MERCHANT_PREVIEW !== "0") return action === "catalog" ? json({ connected: false, demo: true }) : failure("preview", 403);
  const ip = clientIp(request);
  // Other APIs can run without a limiter. Live commerce requires its own binding.
  if (!env.MERCHANT_LIMITER) return failure("configuration");
  try {
    if (!await allowed(env.MERCHANT_LIMITER, (cart ? "cart:" : "read:") + ip)) return failure("busy", 429);
  } catch { return failure("unavailable"); }
  const token = env[merchant.prefix + "_TOKEN"], shop = env[merchant.prefix + "_SHOP"];
  const handle = env[merchant.prefix + "_COLLECTION"] || "ooga-booga-land";
  if (!token || !/^[a-z0-9][a-z0-9-]{0,61}\.myshopify\.com$/.test(shop) || !/^[a-z0-9-]{1,120}$/.test(handle)) return failure("configuration");
  const config = { ...merchant, shop, handle };
  const deadline = AbortSignal.timeout(10000);
  const query = async (document, variables) => {
    const headers = { "Content-Type": "application/json", "Shopify-Storefront-Private-Token": token };
    if (ip !== "local") headers["Shopify-Storefront-Buyer-IP"] = ip;
    const response = await send("https://" + shop + "/api/" + VERSION + "/graphql.json", {
      method: "POST", redirect: "error", headers, signal: deadline, body: JSON.stringify({ query: document, variables })
    });
    if (!response.ok) throw Error("Shopify unavailable");
    const result = await response.json();
    if (result.errors?.length || !result.data) throw Error("Storefront query failed");
    return result.data;
  };
  try {
    const lines = cart ? await linesOf(request, merchant.capacity) : null;
    if (cart && !lines) return failure("invalid", 400);
    // A checkout always reads Shopify afresh and refreshes the edge copy for the next shopper.
    const path = "/api/merchants/" + slug;
    const key = new Request(new URL(path + "/shelf-" + VERSION + "/" + shop + "/" + handle, env.SITE_ORIGIN));
    const hit = !cart && await cache?.match(key);
    const catalog = hit ? await hit.json() : await readCollection(config, query);
    if (!hit && cache) await cache.put(key, json(catalog, 200, { "cache-control": "public, max-age=25" })).catch(() => {});
    if (cart) return await checkout(config, lines, catalog, query);
    if (photo) {
      const image = catalog.items.find(v => v.id === photo)?.image;
      if (!image) return failure("missing", 404);
      const res = await send(image, { redirect: "error", signal: deadline });
      const type = res.headers.get("content-type")?.split(";")[0];
      if (!res.ok || !["image/jpeg", "image/png", "image/webp", "image/avif"].includes(type)) return failure("image", 502);
      return new Response(res.body, { headers: { "content-type": type, "cache-control": "public, max-age=30", "x-content-type-options": "nosniff" } });
    }
    return json({ connected: true, ...catalog, items: catalog.items.map(item => {
      const version = item.image && new URL(item.image).searchParams.get("v");
      const suffix = /^\d{1,20}$/.test(version) ? "?v=" + version : "";
      return { ...item, image: item.image ? path + "/image/" + item.id + suffix : null };
    }) });
  } catch { return failure("unavailable"); }
};

