# Contributing to TrueOrigin

Thank you for helping build an open system that anyone can use to check if a product is real.

TrueOrigin follows a Linux style model. Open code, neutral governance, and many independent contributors. No single company owns the network. No single contributor can take it away.

## Who can contribute

1. Makers can add product records, scan events, and feedback from the field.
2. Labs can add signed test results and explain what a result proves and what it does not prove.
3. Regulators can add stamps, recall notices, and guidance on what the law requires.
4. Developers can add code, fix bugs, improve the scan page, improve the producer tool, and improve docs.
5. Researchers can add fraud detection ideas, scan anomaly rules, audit methods, and plain language explanations.

You do not need permission to start. Fork the repo, make a clear change, and open a pull request.

## How to contribute code

1. Fork the repo and create a branch for your change.
2. Keep the site static, with no build step and no paid service.
3. Keep the consumer scan free, with no app, no account, no token and no wallet.
4. Keep the code simple enough to run on a cheap phone.
5. Test your change locally by opening the pages in a browser and trying the demo serials in the README.
6. Write plain language in docs and in the user interface. Avoid jargon where a plain word will do.
7. Open a pull request with a short summary. Say what you changed, why it helps, and how you tested it.

## How to contribute signed attestations

A signed attestation is a claim that a named party stands behind.

1. Say who you are, and what authority you have to make the claim.
2. Say exactly what you checked, when you checked it, and what the result was.
3. Sign it with a digital key, so others can check the signature later.
4. Never sign a result you did not check yourself.
5. If you find an error in a record you signed, say so in public and sign a correction.

TrueOrigin does not pretend a ledger proves a first entry was true. It makes a lie harder to hide by showing who vouched for what, in public, with signatures that can be checked.

## How to contribute as a maker

1. Try the producer tool in `producer.html`.
2. Tell us what is missing for a real farm, a real factory, or a real shop.
3. Share sample data with names changed where needed, so others can test with realistic records.
4. Report what it costs in time and labels to use the tool in real life.

## How to contribute as a lab or regulator

1. Tell us what a test result must contain to be useful to a shopper.
2. Tell us how a certificate should be signed so it can be checked without phoning your office.
3. Tell us what recall data must look like so a deactivated serial shows red at once.

## How to report a problem

Open an issue. Say what you tried, what you expected, and what you saw instead. Include the serial or the GS1 Digital Link you used, if it is a public demo serial. Do not include private keys, passwords, or personal data.

## How to suggest a new feature

Open an issue first, before writing a lot of code. Say the problem in plain language, who it helps, and what the simplest version would look like. Small, clear changes are welcome. Large changes are welcome too, if they stay simple for the shopper.

## Code of conduct

Be kind, be honest, and be specific. Do not claim a result you cannot show. Do not add a feature that makes scanning harder, slower, or paid. Do not add a tracker, an advert, or a login wall to the scan page. The scan page must stay free and fast for everyone.

## License

All contributions are under Apache 2.0, the same license as this repo.
