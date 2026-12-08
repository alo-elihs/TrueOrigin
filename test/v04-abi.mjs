// Pinned v0.4 ABI for the live chain tests.
//
// The live contract on Polygon Amoy is v0.4, and its ABI is frozen:
// the functions the chain tests call (makerInfo, isSerialUsed,
// verifyProduct, makerVerificationLevel, getPrefixOwner) lived on
// the registry in v0.4. In v0.8 the read functions moved to
// ProductRegistryViews, so build/ProductRegistry.json no longer
// declares them. These tests must keep calling the LIVE v0.4
// contract with the v0.4 ABI, not the current build artifact.
//
// Signatures below are copied from the v0.4 contract source at the
// base commit (git show cb0d644:contracts/ProductRegistry.sol).
// Keep this list minimal: only the functions the chain tests call.
export const V04_ABI = [
  "function makerInfo(address maker) view returns (bool approved, bool verified, bool openMaker, string name)",
  "function isMaker(address maker) view returns (bool)",
  "function isVerifiedMaker(address maker) view returns (bool)",
  "function makerVerificationLevel(address maker) view returns (uint8)",
  "function isSerialUsed(string gtin, string serial) view returns (bool exists, uint256 scanCount, bool concealedUsed)",
  "function verifyProduct(string gtin, string serial, bytes32 expectedHash) view returns (bool exists, bool hashMatches, address signer, bool signatureOk, bool deactivated, bool concealedUsed, uint256 scanCount)",
  "function getPrefixOwner(string companyPrefix) view returns (address)",
];
