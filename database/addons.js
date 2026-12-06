const roundMoney = (amount) => Math.round((amount + Number.EPSILON) * 100) / 100;

export const normalizeAddonSelections = (addons) => {
  if (addons == null) return [];
  if (!Array.isArray(addons)) throw new Error('Selected add-ons must be a list.');

  const seen = new Set();
  return addons.map((item) => {
    const addonId = typeof item?.addonId === 'string' ? item.addonId.trim().toLowerCase() : '';
    const quantity = Number(item?.quantity);
    if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(addonId) ||
      !Number.isSafeInteger(quantity) || quantity < 1) {
      throw new Error('Each selected add-on needs a valid ID and a positive whole-number quantity.');
    }
    if (seen.has(addonId)) throw new Error('An add-on cannot be listed more than once.');
    seen.add(addonId);
    return { addonId, quantity };
  }).sort((a, b) => a.addonId.localeCompare(b.addonId));
};

export const buildAddonSnapshots = ({ selections, catalog, reservedQuantities = new Map() }) => {
  const addonsById = new Map(catalog.map((addon) => [String(addon.id), addon]));
  if (selections.length !== addonsById.size) throw new Error('One or more selected add-ons are unavailable.');

  return selections.map(({ addonId, quantity }) => {
    const addon = addonsById.get(addonId);
    const price = Number(addon?.price);
    if (!addon || addon.is_active === false || !Number.isFinite(price) || price < 0) {
      throw new Error('One or more selected add-ons are unavailable.');
    }
    const stockQuantity = addon.stock_quantity == null ? null : Number(addon.stock_quantity);
    const reserved = Number(reservedQuantities.get(addonId) || 0);
    if (stockQuantity !== null && (!Number.isInteger(stockQuantity) || stockQuantity < 0 || reserved + quantity > stockQuantity)) {
      throw new Error(`Not enough stock is available for ${addon.name}.`);
    }
    const priceSnapshot = roundMoney(price);
    return {
      addon_id: addonId,
      addon_name_snapshot: String(addon.name),
      addon_price_snapshot: priceSnapshot,
      quantity,
      total_price: roundMoney(priceSnapshot * quantity),
      category: addon.category,
    };
  });
};

export const calculateAddonTotal = (snapshots) =>
  roundMoney(snapshots.reduce((total, item) => total + Number(item.total_price), 0));

export const getAvailableAddonStock = (stockQuantity, reservedQuantity) => {
  if (stockQuantity == null) return null;
  return Math.max(0, Number(stockQuantity) - Number(reservedQuantity || 0));
};
