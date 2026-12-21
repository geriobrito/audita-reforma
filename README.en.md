# Audita Reforma

[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/geriobrito/audita-reforma/badge)](https://scorecard.dev/viewer/?uri=github.com/geriobrito/audita-reforma)

[Português brasileiro](README.md)

Audita Reforma is an open-source tool for checking tax XML files under Brazil’s consumption tax reform. It checks the IBS and CBS amounts shown on batches of electronic tax documents, flags discrepancies for each line item and cites the legal basis for each finding. All processing happens locally. XML files stay on your computer.

> The project is under development. The first release is planned for January 2027.

## Why this project exists

Brazil’s federal revenue service (Receita Federal) provides its official calculator through an API designed for systems that issue tax documents. During the transition to the new tax system (2027–2033), accounting firms and developers of smaller systems also need a way to check invoices that have already been issued. Audita Reforma lets them run those checks locally and inspect how the tool reached each result.

## What we’re building

- A TypeScript library for checking XML files, starting with NF-e and later adding NFS-e and NFC-e
- A versioned package of official data, including CST codes, cClassTrib classifications and tax rates, with the source, date and hash for each dataset
- A website where accountants can drag and drop XML files and download a discrepancy report
- A command-line tool for checking a whole folder of XML files at month-end
- Tests that compare the results with the official Receita Federal calculator

## How to contribute

Accountants can review rules and describe anonymized real-world cases. Use synthetic XML to illustrate a case and keep client files private. Developers can contribute code and tests. Look for issues labeled [good first issue](https://github.com/geriobrito/audita-reforma/labels/good%20first%20issue) or [help wanted](https://github.com/geriobrito/audita-reforma/labels/help%20wanted).

## Disclaimer

This tool helps check tax documents. It does not replace an accountant’s judgment or the applicable legislation.

## License

[MIT](LICENSE)
