# Certificados CA públicos pinados (`@audita-reforma/dados`)

Este diretório contém exclusivamente **certificados públicos de Autoridades Certificadoras Raiz (Root CAs)** necessários para verificação TLS estrita ao baixar as planilhas oficiais do Portal Nacional da NF-e (`https://www.nfe.fazenda.gov.br`).

> Nenhuma chave privada é armazenada aqui. O arquivo `isrg-roots.pem` contém apenas certificados públicos (`BEGIN CERTIFICATE`).

## Proveniência de `isrg-roots.pem`

- **Data da coleta e conferência:** `2026-12-20`
- **Fonte oficial:** [Let's Encrypt — Chains of Trust](https://letsencrypt.org/certificates/)
- **Motivo técnico:** o servidor `www.nfe.fazenda.gov.br` apresenta cadeia Let's Encrypt Generation Y (`CN=www.nfe.fazenda.gov.br` → `CN=YR2` → `CN=Root YR`) omitindo o cross-sign para `ISRG Root X1`. Em runners `ubuntu-latest` e em bundles CA anteriores do Node.js, o `ISRG Root YR` ainda não consta no bundle padrão, causando erro `unable to get local issuer certificate` (`curl` código `60`).

| Certificado | Subject / Issuer | Validade (UTC) | URL oficial | SHA-256 Fingerprint |
| --- | --- | --- | --- | --- |
| **ISRG Root YR** | `C=US, O=ISRG, CN=Root YR` (self-signed) | `2025-09-03` → `2045-09-02` | `https://letsencrypt.org/certs/gen-y/root-yr.pem` | `E5:7B:7E:6F:15:0C:41:91:02:E8:D5:C0:55:72:9F:F9:67:B9:D1:A8:29:BF:00:CE:C8:9C:A6:04:EB:F4:A8:6F` |
| **ISRG Root X1** | `C=US, O=Internet Security Research Group, CN=ISRG Root X1` (self-signed) | `2015-06-04` → `2035-06-04` | `https://letsencrypt.org/certs/isrgrootx1.pem` | `96:BC:EC:06:26:49:76:F3:74:60:77:9A:CF:28:C5:A7:CF:E8:A3:C0:AA:E1:1A:8F:FC:EE:05:C0:BD:DF:08:C6` |

## Como conferir os fingerprints localmente

```bash
node -e "import('node:crypto').then(async ({X509Certificate}) => { const fs = await import('node:fs'); const raw = fs.readFileSync('packages/dados/certs/isrg-roots.pem', 'utf8'); for (const block of raw.match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g)) { const c = new X509Certificate(block); console.log(c.subject.replace(/\n/g, ', '), '->', c.fingerprint256); } })"
```
