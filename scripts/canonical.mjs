// Canonical birth record for TrueOrigin v0.2.
// The product hash stored on chain is keccak256 of this exact JSON.
// Key order is fixed, so any reader can recompute the same hash.
// Fields only: gtin, serial, product, maker, makerLocation, batch,
// produced, expiry, labResult, certificates. No link and no createdAt,
// because both are derived or not reproducible. This is a subset of the
// v0.1 birth record in core/identity.js, with the same field names.
export function canonicalBirthRecord(product, serial) {
  return {
    gtin: product.gtin,
    serial,
    product: product.name,
    maker: product.maker,
    makerLocation: product.makerLocation,
    batch: product.batch,
    produced: product.produced,
    expiry: product.expiry,
    labResult: product.labResult,
    certificates: product.certificates,
  };
}

export function canonicalBirthJson(product, serial) {
  return JSON.stringify(canonicalBirthRecord(product, serial));
}
