# OBL Merchant Platform

Farmer Bill’s Provisions is the first Shopify merchant. The browser uses the same-origin merchant API. The Cloudflare Worker holds the credentials and restricts access to the approved shop and collection. The island room and donation simulator have no commerce responsibilities.

## Merchant handoff

1. Ask the merchant to install [Shopify Headless](https://apps.shopify.com/headless) if needed, create a storefront named Ooga Booga Land, and open **Manage API access → Storefront API → Manage**. Shopify [shares API permissions across Headless storefronts](https://shopify.dev/docs/storefronts/headless/building-with-the-storefront-api/manage-headless-channels). Review existing access before making changes. A collection filters what OBL serves. It does not restrict the Shopify token to that collection.
2. Confirm [Storefront API scopes](https://shopify.dev/docs/api/usage/access-scopes) for product listings, inventory and cart access. The handles are `unauthenticated_read_product_listings`, `unauthenticated_read_product_inventory`, `unauthenticated_read_checkouts` and `unauthenticated_write_checkouts`. This integration needs no customer accounts, orders or Admin API credentials.
3. Ask for a manual collection with handle `ooga-booga-land`. Make both the [collection](https://help.shopify.com/en/manual/products/collections/collection-settings) and its active products available on Headless. Use the first available variant as the keeper’s pick. The first 150 characters of the description appear at the table. Each listed product should support a one-time US purchase in USD.
4. Collect the permanent lowercase shop hostname ending in `.myshopify.com` and the collection handle. Receive the private Storefront API token through a recipient-restricted expiring password manager share. Never paste it into chat, a ticket, a URL, a screenshot or source control.

## Demonstrate the store

Open [the entrance](/dsb-farmer-bills?view=farmer-door) or [the packing table](/dsb-farmer-bills) on production or staging. Select **Review**, then **Demo checkout**. Pick a shipping speed and select **Place demo order**. The sample destination and test card require no input. The receipt stays in the page. Both Worker configurations default to `MERCHANT_PREVIEW=1`. It returns demo mode for the catalog and blocks cart and photo requests even if credentials have been entered. No merchant credentials are needed for the demo. See the [walkthrough](dsb-farmer-bills.md).

## Activate staging first

Get maintainer approval for the venue and external requests before enabling the integration. Confirm the merchant approves the catalog and checkout experience.

In [Cloudflare Workers](https://developers.cloudflare.com/workers/configuration/secrets/), select **Workers & Pages → oogaboogaland-staging → Settings → Variables and Secrets**. Add these as encrypted secrets. Set both required values together. Use separate private storefront tokens per environment when available.

| Binding | Value |
|---|---|
| `FARMER_BILLS_SHOP` | Required. Exact Shopify hostname only, without scheme, slash or path. The API must return the primary domain `farmerbillsprovisions.com` or its www form. |
| `FARMER_BILLS_TOKEN` | Required. Private **Storefront API** token for server requests. |
| `FARMER_BILLS_COLLECTION` | Optional. Exact collection handle if different from `ooga-booga-land`. Lowercase alphanumeric characters and hyphens. |

After adding secrets, set `MERCHANT_PREVIEW` to the string `"0"` in the staging configuration and deploy through the staging workflow. Keep production separate. The staging and production MERCHANT_LIMITER namespaces are 2021 and 1021. Leave production in demo mode until its own credentials and release are approved. The Worker code, rate-limit binding and built page must all be deployed. Coordinate with the project maintainer because Worker deployments can interrupt game sessions.

1. On the staging origin, open `/api/merchants/farmer-bills/catalog`. Confirm `connected: true`, the expected assortment, USD prices in cents and the desired order. The response should contain no credentials or exact quantities. An empty list can mean all products are unpublished, unavailable to the US market or subscription-only. A configuration failure usually points to the shop host, handle, scopes, token, publication or collection size.
2. Open `/dsb-farmer-bills` on that same origin. Avoid `nosim` and `net=0` for a live check. Compare an available item, a discounted item and a sold-out item with Shopify where available. Check the product photo and keeper’s pick. Verify a merchant-approved collection edit appears within roughly a minute, allowing for Shopify propagation.
3. Test a mixed crate and a duplicate item. **Check with Shopify** creates a real cart. Compare the Shopify estimate and open the returned checkout in an isolated browser profile. Check products, quantities, currency, applied discounts and the merchant identity. Stop before payment. Never share the checkout URL or its key.
4. After acceptance, repeat configuration and verification on `oogaboogaland-production` at `https://oogabooga.land`. Test on a physical phone as well. For rotation, update the environment secret, verify the new token and revoke the old one in Headless. To suspend live shopping, revoke the token and keep the shop binding in place. A previously cached shelf can last 25 seconds and checkout always revalidates.

## Runtime contract

- `GET /api/merchants/<slug>/catalog` reads the ordered collection through the [Storefront API](https://shopify.dev/docs/api/storefront/latest). Visible, active shops refresh every 30 seconds. The Worker caches normalized products at the edge for 25 seconds. Quantity bands are sold out, backorder, low (one to five) and available. Store policies that allow selling after zero can produce backorders.
- `GET /api/merchants/<slug>/image/<variant>` serves raster product photography from approved Shopify hosts using the collection lookup. No third-party scripts, credentials or image origins are added to the page.
- `POST /api/merchants/<slug>/cart` accepts same-origin JSON with a `lines` array of string variant IDs, integer quantities and expected integer cent prices. A fresh collection check precedes [cartCreate](https://shopify.dev/docs/api/storefront/latest/mutations/cartCreate). A changed price, missing item, Shopify warning or altered quantity returns `changed: true` without a checkout link. The browser offers a fresh review. The estimate can differ after discounts, taxes or shipping. Checkout remains authoritative.
- The Worker forwards the Cloudflare buyer IP to Shopify for server-side Storefront calls. It sends no OBL login, player name, cookies, voice data or account ID. It stores no cart or order in D1. Treat checkout URLs as sensitive. The application has no payment confirmation callback.
- The first integration supports up to 100 products, 32 variants per product and 250 variants total. Oversize collections fail closed. Farmer Bill’s supports four items per crate. Physical shelves display up to four variants in each of three bays. Additional items are always available in the packing menu. New variants receive stable ID-based codes and generic pouch artwork. New bespoke art, a change to the original boxed product recipes or a different commerce provider can require code changes.
- A file preview, `?demo=1`, `nosim` or `net=0` uses demo mode. Only an explicit `MERCHANT_PREVIEW="0"` permits live access. Missing credentials, a missing limiter or a failed catalog refresh suspends shopping. Only a verified Shopify cart can provide a checkout link.

## Add another merchant

Register its slug, approved primary domain, environment prefix and capacity in `worker/src/merchants.js`. Keep capacity within the 20 returned cart lines. Configure the corresponding shop, collection and token bindings. Create a venue adapter using `BL.merchants.create(slug, onCatalog)`, call `start()` on entry and `stop()` on exit, and map Shopify variants to the venue’s fixtures. Keep each merchant’s checkout separate. Verify the current API version and the merchant’s actual checkout host before launch.

Run `npm --prefix worker test`, `node test/run.mjs farmer-unit` and `npm run build:site` when verifying this integration. Worker tests use simulated Shopify responses.
