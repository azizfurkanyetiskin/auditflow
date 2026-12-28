# AuditFlow

A Turkish invoice reconciliation workspace for accounting teams. Compare two ledgers, investigate discrepancies and export review evidence. The interface is in Turkish. See OKU.txt for Windows setup.

## Source code

[Download source ZIP](https://github.com/azizfurkanyetiskin/auditflow/archive/refs/heads/main.zip) · [Java backend](src/main/java/tr/audit/) · [React frontend](web/) · [Unit tests](src/test/java/tr/audit/)

| Feature | Java / Spring Boot | React / TypeScript |
| --- | --- | --- |
| Invoice matching and VAT checks | [Engine.java](src/main/java/tr/audit/Engine.java) | [main.tsx](web/main.tsx) |
| Current accounts and bank balances | [Balances.java](src/main/java/tr/audit/Balances.java) | [balances.tsx](web/balances.tsx) |
| API and data handling | [App.java](src/main/java/tr/audit/App.java) | [data.ts](web/data.ts) |

## Run

The source repository excludes compiled binaries. Build from source below, then copy target/AuditFlow.jar to the project root. A prebuilt distribution already includes this file. With Java 21 installed, run `java -jar AuditFlow.jar` from the extracted directory or use Baslat.bat on Windows. Open http://127.0.0.1:8787 and choose **Yeni şirket oluştur**. The embedded H2 database persists in ./data. Start with **Örnek veriyi çalıştır** to generate 49 invoice keys including 7 exceptions. The signed difference is TRY 16,250 and the sum of absolute differences is TRY 22,350.

### Build from source

Use Node 24, Maven 3.9 and JDK 21. The frontend build writes bundled assets to Spring's static resource directory.

```sh
cd web
npm ci --legacy-peer-deps
npm run build
cd ..
mvn verify
java -jar target/AuditFlow.jar
```

For PostgreSQL, create a local .env file containing DB_PASSWORD with a unique random value and run `docker compose up --build`. The database uses a named volume. The app is exposed on loopback only. H2 data and Compose data are separate. Never commit .env, data or uploaded customer files.

## Workflow and design

- React and TypeScript use ExcelJS and Papa Parse to read single-sheet XLSX and semicolon-delimited UTF-8 CSV in the browser. PDFBox extracts text from PDF lists on the server. PDF inputs must follow the same semicolon layout as CSV. Scans and arbitrary invoice layouts are unsupported.
- Use the first three columns below or all six. Each row represents a whole invoice. Use the seller's ten-digit tax ID as text on both sides. Use signed TRY amounts with up to nine integer digits and two decimal places. No thousands separators or formulas. Max 2,000 records and 3 MB per source, 20 PDF pages. See examples for a matched pair.

```text
VKN;Fatura No;Tutar;Matrah;Oran;KDV
0123456789;ABC2026000000001;1200,00;1000;20;200
```

- Java 21 and Spring Boot group by VKN and case-insensitive invoice number. The engine sums integer kuruş, preserving duplicate entries. Net equals ledger minus partner. Absolute differences are summed per key to reveal offsetting discrepancies. Counts overlap when one invoice has several flags. Missing sides, repeats, amount mismatches and optional single-rate VAT arithmetic are independent checks. VAT rounds half away from zero to kuruş. This does not validate a statutory rate or handle withholding or multi-rate invoices.
- Click a row for source details. Filters affect downloaded Excel, CSV and browser print output. Summary totals cover the full report. Prefer XLSX for identifiers with leading zeros.
- JDBC stores reports, normalized invoice rows, company membership and an event log. Server sessions expire after 30 idle minutes. The first user in each newly created company is its manager. Managers can create auditors, view events and delete reports. Auditors can create and view reports in their own company. Usernames are globally unique. A new registration with the same company name creates a separate workspace.
- Optional AI uses the OpenAI Responses API. Set OPENAI_API_KEY in the server process environment and restart. OPENAI_MODEL overrides the default gpt-4.1-mini. Compose can read both from .env. An explicit click sends only counts, with store disabled. Provider charges may apply. Without a key the app displays a deterministic checklist. AI suggestions require human review.

## Verification

Run `mvn test` for 17 reconciliation tests. For the authorization integration test, start a disposable instance on port 8789 with `java -jar target/AuditFlow.jar --server.port=8789 --spring.datasource.url=jdbc:h2:mem:test` and run `python tests/permissions.py` with Python 3. This creates test accounts. The GitHub Actions workflow builds the UI, runs Maven verification and checks role boundaries.

## Deployment scope

This release is designed for local demos using synthetic records. Live OpenAI calls, the Windows launcher and Compose orchestration need environment-specific validation. Before hosting, add controlled onboarding, account recovery and revocation, abuse protection, HTTPS, secure cookies, file processing isolation, encrypted storage, backups and retention policies. Review dependencies and data handling before using customer data. The audit trail is operational history, not tamper-proof evidence.

## Balance checks in 1.1

Use **Cari hesap** for reciprocal counterparty balances and **Banka bakiyesi** for bank statements. Upload two single-sheet XLSX or semicolon-delimited CSV snapshots in TRY. Both files must share one closing date and a common account code scheme. One row per code, maximum 2,000 per side. See the paired examples. Use the first three headers for balance-only checks or all six for optional roll-forward validation.

- Reciprocal ledgers use debit-positive balances on each side. Difference equals the sum of signed balances.
- Bank checks subtract the signed statement balance from the ledger. Movement columns in the bank file are inflows and outflows.
- Opening plus debit minus credit must equal closing when movements are supplied. Totals are nonnegative. Missing accounts appear separately and never enter paired differences. The report covers account summaries only, without external bank connections or transaction matching.
- Reports are scoped by company and stored in the balances table. Managers can delete reports. Each module lists its own history.
