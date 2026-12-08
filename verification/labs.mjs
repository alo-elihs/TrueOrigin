// TrueOrigin lab key registry, v0.8-verify.
//
// Problem, from the audit: the lab result on a product is free text,
// and certifyMaker stores a hash the owner supplies, with no lab
// signature checked anywhere. A maker can write any lab result, so
// Certified means nothing more than the owner's word.
//
// This module is the fix. A lab is only trusted when it is in this
// registry, with its accreditation checked by a human first, and a
// lab attestation is only valid when the lab signed the exact
// attestation message with the key in the registry. The registry
// starts empty: no lab is trusted by default. The operator adds a
// lab only after checking its ISO/IEC 17025 accreditation with the
// accreditation body that issued it, and the lab's public key, the
// Ethereum address it signs with, is recorded here.
//
// This file is Node only: it imports ethers to recover the signer
// from a signature. The browser never imports it. The relayer
// verifies attestations server side, and the owner verifies one
// before calling certifyMaker on chain.
//
// A lab attestation signs this exact message, nothing else:
//   TrueOrigin lab attestation
//   maker: <maker address, lowercase>
//   lab: <lab id>
// The signature is over that message, with the lab's key. The
// attestation is bound to one maker, so it cannot be replayed for
// a different maker, and it is bound to one lab id, so it cannot
// be replayed for a different lab.

import { ethers } from "ethers";

// The registry. Each entry: id, name, country, accreditationBody,
// accreditationNumber, publicKey (the Ethereum address the lab
// signs with), and addedAt. Starts empty on purpose.
export const LAB_REGISTRY = [];

export function attestationMessage({ makerAddress, labId }) {
  return (
    "TrueOrigin lab attestation\n" +
    `maker: ${String(makerAddress || "").trim().toLowerCase()}\n` +
    `lab: ${String(labId || "").trim()}`
  );
}

export function getLab(labId) {
  return LAB_REGISTRY.find((l) => l.id === String(labId || "").trim()) || null;
}

export function listLabs() {
  return LAB_REGISTRY.map((l) => ({ ...l }));
}

// Add a lab to the registry. The caller is the operator, after a
// human checked the accreditation with the issuing body. Returns
// the entry. Throws on a bad id, a duplicate id, or a bad key.
export function registerLab(entry) {
  const id = String(entry?.id || "").trim();
  if (!/^[a-z0-9][a-z0-9-]{1,63}$/.test(id)) {
    throw new Error("Lab id must be lowercase letters, digits, and dashes, 2 to 64 characters.");
  }
  if (getLab(id)) throw new Error(`Lab ${id} is already in the registry.`);
  if (!entry.name || !entry.country || !entry.accreditationBody || !entry.accreditationNumber) {
    throw new Error("A lab needs a name, country, accreditation body, and accreditation number.");
  }
  if (!entry.publicKey || !/^0x[0-9a-fA-F]{40}$/.test(entry.publicKey)) {
    throw new Error("A lab needs a valid public key, the Ethereum address it signs with.");
  }
  const record = {
    id,
    name: String(entry.name).trim(),
    country: String(entry.country).trim().toUpperCase(),
    accreditationBody: String(entry.accreditationBody).trim(),
    accreditationNumber: String(entry.accreditationNumber).trim(),
    publicKey: String(entry.publicKey).trim().toLowerCase(),
    addedAt: new Date().toISOString(),
  };
  LAB_REGISTRY.push(record);
  return { ...record };
}

// Verify a lab attestation. Returns { valid, labId, labName, reason }.
// Valid needs three things: the lab is in the registry, the
// signature recovers to the lab public key, and the message is the
// exact attestation message for this maker and this lab.
export function verifyLabAttestation({ labId, makerAddress, signature } = {}) {
  const lab = getLab(labId);
  if (!lab) {
    return { valid: false, labId: labId || null, labName: null, reason: `Lab "${labId}" is not in the TrueOrigin lab registry, so its attestation cannot be trusted. Add the lab only after checking its accreditation.` };
  }
  if (!makerAddress || !/^0x[0-9a-fA-F]{40}$/.test(makerAddress)) {
    return { valid: false, labId: lab.id, labName: lab.name, reason: "No valid maker address was supplied with the attestation." };
  }
  if (!signature || typeof signature !== "string") {
    return { valid: false, labId: lab.id, labName: lab.name, reason: "No lab signature was supplied." };
  }
  let recovered;
  try {
    recovered = ethers.verifyMessage(attestationMessage({ makerAddress, labId: lab.id }), signature);
  } catch (e) {
    return { valid: false, labId: lab.id, labName: lab.name, reason: `The lab signature could not be read: ${e.message}` };
  }
  if (recovered.toLowerCase() !== lab.publicKey.toLowerCase()) {
    return { valid: false, labId: lab.id, labName: lab.name, reason: `The signature recovers to ${recovered}, not to the registered lab key ${lab.publicKey}, so this attestation was not signed by ${lab.name}.` };
  }
  return { valid: true, labId: lab.id, labName: lab.name, reason: `${lab.name} signed the attestation for this maker, and the lab is in the registry with ${lab.accreditationBody} accreditation ${lab.accreditationNumber}.` };
}
