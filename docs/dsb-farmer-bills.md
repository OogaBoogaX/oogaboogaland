# Farmer Bill’s Provisions · VAC 6

Look for the red sign and striped awning on the west face of VAC 6 in lower Chora (x 4, z 44, historical building `VACANT 5`). The house opposite Maxis Club is vacant again. Use the context button or Space. A direct visit to `/dsb-farmer-bills` starts at the table. Arrival through Bifrost keeps the normal island entrance.

## A first visit

1. Select a pouch on the shelf, ask the keeper for a recommendation or inspect the drying rack. Turn a sample at the packing table and add up to four bags. The pouches are illustrations. The merchant’s product pages have the current labels.
2. Try one of each stick flavor. The table uses the store’s single variety pack variant. Remove a flavor on the packing slip to return to individual bags. Under Crate codes, share a mix like `DDGS` or recreate it in a separate cart.
3. Take the right aisle to the red doors. On the illustrated Florida ranch, face the fence, fill the trough at the windmill on the right and open the center gate. Watch the herd cross. Return through the blue barn doors. Ranch progress and crate contents last for the current DSB scene. Each visitor controls their own simulation and cart.
4. In a connected shop, choose Review and Check with Shopify. Check the updated estimate and continue to the merchant’s checkout. In demo mode choose **Demo checkout**, compare standard and express shipping and select **Place demo order** for a sample receipt. The guesthouse and test card are fictional. Nothing is ordered, charged or shipped.

Signed-in players who join voice can talk between the shop and the ranch. Avatar visibility follows each location. See [presence](auth-and-presence.md).

## Merchant setup and maintenance

Follow the [OBL Merchant Platform guide](merchant-platform.md) for merchant permissions, staging, production, privacy, validation and troubleshooting. The connected shop reads products, prices, photos, availability, sale prices and display order from Shopify. The original variant IDs in `src/js/farmer-bills.js` associate products with the hand-built 3D illustrations, bundles and short crate codes. The preview snapshot is separate from live pricing.

Run `node test/run.mjs farmer-unit` for cart arithmetic, the route and collision checks. Use `/dsb-farmer-bills?view=farmer-door` to start outside. Check the route in both directions, including seats, inspection, the packing slip, the demo confirmation and returning with a crate on desktop and touch.
