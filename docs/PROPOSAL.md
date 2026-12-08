# TrueOrigin proposal

## The fixed full idea

TrueOrigin is an open public system that gives every single product its own unique identity, and lets any shopper check in one second if that exact item is real, where it came from, and if its code has been used before.

It does not use the normal barcode. The normal barcode is the same for every bottle of the same drink, so a faker can copy it. TrueOrigin gives each unit a unique serial number at the factory, printed as a QR code using the GS1 Digital Link standard. That serial is the fingerprint for that one unit only. No two units share it.

Each unit has two codes. The public QR on the outside shows origin, journey, batch, expiry, lab results and certificates. The concealed code inside the pack is hidden until the pack is opened. It can be used only once. The first time it is checked it is recorded on a public ledger. If anyone tries to use it again, the system flags it as already used.

Only verified makers can create a birth record. A maker must prove who they are, sign the record with a digital key, and have lab results and certificates signed by the lab or regulator that issued them. The ledger proves the record was not changed after it was written. The signatures prove who vouched for it. The public scan log proves if the code has been seen before, where, and how many times.

Anyone can read it. Anyone can scan it free, with no app, no account, no token and no wallet. Anyone can build on it, because the code is open source and the data uses open standards. Makers, labs, regulators, retailers, developers and researchers can add to it, in the Linux style, by adding signed attestations and code, not by asking one company for permission.

## 1. The problem

Fake food, fake drugs, fake drinks, fake seeds and fake luxury goods are a global problem. Shoppers have no fast way to know if what is in their hand is real. A fake can harm health, waste money, destroy trust in a real brand, and let criminals profit. The current tools are built for big companies and recalls, not for a shopper in a shop.

## 2. Why existing systems do not solve it

1. VeChain is active and works for big brands, but its product verification tool is enterprise only, quote only, and a small producer cannot join alone.
2. IBM Food Trust is quiet and unclear in 2025 and 2026, with its product page redirected and no recent member count, so it cannot be trusted as a stable home.
3. OriginTrail has open code, but verifiable writes are token gated and it has pivoted to AI memory, with no consumer scan product.
4. Aura and Tracr prove unit level identity works, but only for luxury and diamonds, with NFC chips and per product fees that food margins cannot pay.
5. Wholechain is the most accessible food system, with a free Lite tier, but it is not open source, it is capped at 2 products and 500 events a month, and a plain QR can still be copied.
6. TradeLens, Everledger and ripe.io are dead, which proves a system owned by one vendor or one dominant buyer can disappear and leave records orphaned.

## 3. How TrueOrigin works, step by step

1. Birth. At the factory, a verified maker creates a record for one unit. It includes maker name, location, date, batch, ingredients, expiry, lab result and certificate. The maker signs it. The lab signs its result. The hash of the record goes on a public ledger. The full data stays off chain and portable.
2. Journey. Each handler scans the code when the unit moves. Farm to packer to warehouse to shop. Each event is recorded in EPCIS 2.0 format, with what, when, where and why.
3. Scan. A shopper points a phone camera at the QR. No app needed. The phone opens the public resolver page.
4. Verdict. One screen shows three answers. What is this. Where did it come from. Has this code been used before. Green means first use and signatures check out. Amber means the code has been scanned before, with time and place shown, so the shopper can judge. Red means the concealed code was already used, the serial was deactivated, or the signatures do not match.
5. Flag. If the same serial appears in two places at the same time, or is scanned many times in different cities, the system flags it for the brand and for other shoppers.

## 4. The anti copy design

This is the core fix. A public QR alone is not proof. TrueOrigin makes copying useless in three ways.

1. Unique serial plus public scan log. Every scan is logged with count, time and approximate location, and the shopper sees that history. A copied code cannot fake a clean history.
2. Concealed single use code. For fraud prone foods, a second code is hidden inside the pack or under a scratch seal. It is revealed only on opening, it can be checked only once, and the first check is written to the ledger. A faker who copies the outside QR does not have the inside code. v0.9 covers 16 pack types, so the code has a real hiding place for every common product form: Box, Bottle cap, Label scratch, Sachet and pouch, Sealed bag, Can, Jar and tub, Tube, Blister pack, Drink carton, Vial and ampoule, Drum and bulk container, Loose and bulk sold by weight, Refill, Foil wrapped, and Aerosol and spray can. Honest limits: a vial has no box to hide a code inside, so the code lives under a scratch panel on the label, and a loose product sold by weight has no pack at all, so the code lives only on the sales receipt or weigh label given at the point of sale, with the first use checked there.
3. Dynamic control. The resolver can deactivate a serial that is reported stolen, recalled or compromised. A deactivated code shows red at once.

For high value items where the cost is justified, the same identity can live on an NFC chip with a challenge response, instead of a printed code. For ordinary food, the printed dual QR is the low cost answer.

## 5. The trust design, fixing the oracle problem

A ledger cannot prove the first entry was true. TrueOrigin does not pretend it can. It makes a lie harder to hide.

1. Verified entry only. No anonymous birth record. Makers are checked before they can sign.
2. Multiple attestations. A claim needs more than the maker. A lab, a certifier or a regulator must sign the part they checked.
3. Transparent vouching. The shopper sees who signed what, not just a brand logo. If a lab signs a false result, that signature is public and traceable.
4. Sensors where possible. Temperature, location and other sensor data can be written directly, with no typing.
5. Tamper evident seal. The pack shows if it was opened before sale, so the concealed code cannot be read and reused in advance.

## 6. Technology and standards

Build on standards, do not invent a new identity.

1. Identity: GS1 Digital Link. The QR is a web link with GTIN and serial. That means the same code works at checkout and on a phone. For producers without a GS1 prefix, offer a free standards shaped fallback identifier in the same pattern, so cost is not a gate.
2. Events: GS1 EPCIS 2.0 and CBV 2.0. Every movement is a standard event, so data can move to another vendor and satisfy FSMA 204 export. It does not feed an EU Digital Product Passport for food: food and feed are excluded from the EU Digital Product Passport under ESPR Regulation (EU) 2024/1781, Article 1(2), so no DPP is mandated for food, and this export must never be described as DPP compliance. The EPCIS export itself is real, in `core/epcis.js`: `node scripts/export-epcis.mjs` writes a product journey as an EPCIS 2.0 JSON document.
3. Issuer identity: W3C Decentralised Identifiers and Verifiable Credentials. GS1 identifies the product. Signed credentials identify who vouched for it.
4. Ledger minimalism: Only the hash and the signature go on chain. Data stays off chain, portable and verifiable from the hash alone, so a certificate remains checkable even if the platform closes.
5. Resolver: A public resolver, free to use, like public DNS. One link routes a consumer to a product page, a repairer to instructions, a regulator to compliance data.

## 7. The Linux style open model

The code is open source under Apache 2.0. The network is hosted by a neutral foundation, not by one brand, one retailer or one chain. That is the lesson from TradeLens. Competitors would not share data on a platform owned by a rival. A neutral home lets rivals join.

1. Makers contribute product records and scan events.
2. Labs and certifiers contribute signed test results.
3. Regulators contribute stamps and recall notices.
4. Developers contribute code, the resolver, the scan page and producer tools.
5. Researchers contribute fraud detection, scan anomaly rules and audit methods.

Like Linux, there is a core protocol, the kernel, and many distributions on top. A retailer can ship its own branded scan page. A brand can ship its own dashboard. All of them read the same public identity and the same signed records.

## 8. Consumer experience

One scan, no app, no account, no wallet, no token. One screen, three facts, in the shopper language, fast on a cheap phone in a shop. That is the whole product for a shopper. Usefulness is high in existing studies, ease of use is low at 2.95 out of 5 in a 2024 Shenzhen study of 322 shoppers. TrueOrigin must win on ease first.

## 9. Producer experience

A phone and a printer is enough to start. Register a batch, print serialised QR labels, scan events as goods move. No ERP integration is needed to start. EPCIS export is built, in `core/epcis.js`, and runs with `node scripts/export-epcis.mjs`: it writes a product journey as an EPCIS 2.0 JSON document a buyer or regulator can read. It is a voluntary journey record, not EU Digital Product Passport compliance, because food is excluded from the DPP under ESPR Regulation (EU) 2024/1781, Article 1(2).

## 10. Business model

Free core, paid trust services. This is the Red Hat model, not a per product tax.

1. Free: scan, verify, register up to a generous limit, public resolver, open code.
2. Paid: hosting and support for brands, premium dashboards, fake alerts, data on where fakes spread, certification services, help with GS1 and compliance export.
3. Never charge for verifiability. A token must never gate a check. That is what would recreate the old closed systems.

## 11. Market and starting niche

Start where fakes hurt most and the value per unit justifies unit level proof. Honey, olive oil, wine, organic food, single origin coffee, infant formula, medicines, seeds and premium drinks. Prove it there, with direct to consumer, farm shop and export channels. Do not start with commodity bulk food, where batch level recall is already good enough and margins cannot pay for serialisation.

## 12. Roadmap

1. Phase 1, proof. Build the core protocol, public resolver and one scan page. Pilot with 3 to 5 premium producers in one category, honey or olive oil. Prove a shopper can scan and understand it in seconds, and a producer can print labels with a phone and a printer. This repo is v0.1 of that phase.
2. Phase 2, trust network. Add verified maker onboarding, lab signing, concealed single use codes for fraud prone lines, and public scan anomaly alerts.
3. Phase 3, scale. Add retailer integrations, recall tools, FSMA 204 export, and a neutral foundation with open governance. Expand to new categories and countries.
4. Phase 4, standard. Become the open reference that brands, retailers and regulators can build on, with data portable and certificates verifiable even if one provider closes.

## 13. Costs

Research quotes an MVP at 80,000 dollars to 150,000 dollars, and a full system at 400,000 dollars to 1.5 million dollars. TrueOrigin must be built leaner, with open code, a public chain or low cost ledger, and data off chain. Gas is measured, not guessed: see `docs/COSTS.md`, which prices a 3 unit batch at about $0.031 on Polygon mainnet at 275 gwei and POL $0.061, dated 8 December 2026, and retires the old about a cent a batch guess. The money is in integration, onboarding, labels, training and support. Keep the producer entry near zero, and charge for support and trust services only after value is proved. V0.1 in this repo costs zero to run, because it is static and free on GitHub Pages.

## 14. Risks and honest limits

1. First entry fraud cannot be eliminated, only made harder to hide. Any claim to eliminate counterfeiting would repeat the marketing error of the first wave.
2. Adoption is slow without a buyer mandate or a price premium. Build from the bottom up, with producers who gain direct sales, not by building a network and hoping others join.
3. GS1 prefix cost and label printing are real barriers for the smallest producers. The fallback identifier must be credible.
4. If the system is not GS1 and EPCIS compatible, it will be bypassed by platforms that need standards shaped data. Standards first is not optional. That does not make TrueOrigin EU Digital Product Passport compliant for food: food is excluded from the DPP under ESPR Regulation (EU) 2024/1781, Article 1(2), and no DPP is mandated for it.
5. A copied outside QR will still show a true history for that code. The verdict must come from the single use inside code and the scan log, not from the outside QR alone.

## 15. What success looks like

Success is not a blockchain. Success is a shopper in any country, with any cheap phone, scanning a pack and knowing in one second if it is real. Success is a small honey producer in one country selling to a buyer in another country with proof that travels with the jar. Success is a fake that is flagged the second time its code is used, and a brand that can see where fakes appear.
