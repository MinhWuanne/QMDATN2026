// A Buy now navigation selects just the requested variant; an ordinary cart
// visit selects all items. A missing requested variant must not select others.
export function getCartSelection(items, previous, preferredVariantId) {
  const ids = items.map((item) => item.id);
  if (previous !== null) return previous.filter((id) => ids.includes(id));
  if (!preferredVariantId) return ids;
  return items
    .filter((item) => (item.variantId || item.variant?.id) === preferredVariantId)
    .map((item) => item.id);
}

export function getBuyNowCartPath(variantId) {
  return "/cart?" + new URLSearchParams({ variantId }).toString();
}
