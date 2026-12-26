[Português](README.md)

# Audita Reforma

[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/geriobrito/audita-reforma/badge)](https://scorecard.dev/viewer/?uri=github.com/geriobrito/audita-reforma)

Audita Reforma is an open-source tool for checking XML invoices under Brazil’s consumption tax reform. It checks the IBS and CBS amounts shown on batches of electronic invoices and explains each discrepancy by line item, with references to the relevant legislation. All processing happens locally. XML files stay on your computer.

> Under development. Public `0.x` releases are available on the [website](https://auditareforma.com.br/) and npm. See the [changelog](CHANGELOG.md) for release details.

## What the tool checks

- **NF-e (model 55)** uses rules `CR001` through `CR007`.
- **National standard NFS-e (layouts 1.01 and 1.02)** uses rules `CR101` through `CR108` for service providers under the regular tax regime and reporting periods through 31 December 2026. Simples Nacional, MEI, special cases and periods from 2027 onwards receive a “não conferido” (not checked) notice. See the [NFS-e sources](docs/fontes-nfse.md).

The [core package README](packages/core/README.md) describes the rules.

## Why this project exists

The Brazilian Federal Revenue Service’s official calculator is an API designed for systems that issue invoices. Audita Reforma gives accounting firms and developers of smaller systems an open, local and auditable way to check invoices already issued during the reform transition (2027–2033).

## January and February 2027 invoices (provisional)

The [Portuguese project notes](README.md) describe ongoing proceedings before Brazil’s Supreme Federal Court (ADIs 8.053 and 8.071). They report that an agreement approved on 21 December 2026 would defer collection until 1 March 2027, subject to confirmation by the full court. The rate to display for January and February awaits guidance from the Federal Revenue Service and the CGIBS.

Until then, the tool skips rate comparisons for those two months. If it is unclear whether a requirement applies, the tool issues a warning instead of an error. Other checks continue. Follow [issue #43](https://github.com/geriobrito/audita-reforma/issues/43) for updates.

## Work in progress

- A TypeScript library to check NF-e and national NFS-e XML, with NFC-e to follow
- Versioned official data (CST, cClassTrib and rates) with sources, dates and hashes
- A website where accountants can drop XML files and download a discrepancy report
- A CLI to check a whole folder of XML files at month end
- Tests that compare results against the official Federal Revenue Service calculator

## Website deployment (Firebase Hosting)

**Firebase Hosting** serves the static site from `apps/web/dist`. The root `firebase.json` configures custom HTTP security headers, including `Content-Security-Policy` with `connect-src 'none'` and `frame-ancestors 'none'`, `Strict-Transport-Security`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` and `Cross-Origin-Opener-Policy`. The repository does not include `firebase-tools` as a dependency.

To deploy manually, sign in to Firebase CLI outside the repository using npx or a global installation. Then build all packages and the site from the project root, deploy Hosting only and check the security and cache headers.

```bash
npx firebase-tools login
npm run build
npx firebase-tools deploy --only hosting
curl -I https://auditareforma.com.br/
```

## Contributing

Accountants can review rules and describe cases using synthetic examples. Developers can contribute code and tests. Start with [CONTRIBUTING](CONTRIBUTING.md) for the project's approach to reliability, then look for issues labelled `good first issue` or `help wanted`.

## Disclaimer

This tool assists with checks. It cannot replace an accountant’s assessment or the applicable legislation.

## Licence

MIT
