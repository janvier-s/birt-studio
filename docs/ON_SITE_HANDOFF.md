# BIRT Studio: On-Site / Production Adaptation & Handoff Notes

> **Important Context:** All initial development and validation of BIRT Studio (`Phase 0–1` and the Axelor audit in [OLEAFLY_AXELOR_SPEC.md](OLEAFLY_AXELOR_SPEC.md)) was carried out in a **local demo environment** (macOS laptop, Eclipse BIRT 4.26.0, local `axelor-open-suite` demo repository and localhost PostgreSQL demo data).
>
> **The real work environment on site will differ** in Axelor version, BIRT runtime version, database topology, custom modules/JARs, fonts, security rules, and report complexity. Use this checklist when continuing development and deploying BIRT Studio on site.

---

## 1. Demo vs. On-Site Environment Delta

| Dimension | Local Demo Environment (Dev Baseline) | Real Work Environment (Verify On Site) | Action Required When Continuing On Site |
|---|---|---|---|
| **BIRT Engine & Schema Version** | Eclipse BIRT `4.26.0` (schema `3.2.28`), AOS demo files on `4.25.0` (`3.2.27`) and older `3.2.23` | Company Axelor may run a different BIRT runtime (e.g., `4.8`, `4.13`, `4.16`, `4.25`, or custom fork) | Check `pom.xml` / `build.gradle` and existing production `.rptdesign` `<report version="...">` first. Match the bundled BIRT runtime JARs or enforce **Axelor Compatibility Mode** schema pinning before saving any production report. |
| **Java / JVM Version** | Eclipse bundled OpenJDK 25 (required by BIRT 4.26) | Corporate workstation / server may run JDK 11, 17, or 21 | Align `daemon/` target JDK with the BIRT runtime version chosen for on-site compatibility. |
| **Database & Credentials** | Localhost PostgreSQL demo DB (`localhost:5432`) with sample fixtures | Staging/test/pre-prod PostgreSQL (or MySQL/Oracle) behind VPN/LAN with real business data | **Never point Studio at production write credentials.** Configure a **read-only staging/anonymized DB user** in Axelor Connection Profiles. Store credentials in local env/keychain, and never commit them into `.rptdesign` or repo files. |
| **Report Complexity & Size** | Demo `Invoice.rptdesign` is ~1 MB / 14.6k lines / 15 datasets; 87 standard AOS designs | Real client/company reports are typically **far more complex** (multi-MB XML, deeper nested tables, custom SQL views/stored procs, multi-company legal footers, custom `.rptlibrary` files, heavy Rhino scripts) | Test Studio immediately on the **3 largest/most complex real reports** on site. Profile `BirtDaemon` snapshot latency, Monaco XML scroll/sync speed, and Visual Builder outline rendering; adjust virtualization/limits accordingly. |
| **Axelor Custom Java Helpers & Scripted Data Sets** | Demo uses `ImageTool.getImageBytes`, `I18n.get`, and 3 standard AOS services | Company Axelor modules likely expose **custom Java classes/services** called from Rhino `onCreate`/`onRender`/`open`/`fetch` scripts | Grep the real report repository for `com.axelor.` and `Packages.` on day 1 on site. Extend the `daemon/` shim or configure `BIRT_EXTRA_CLASSPATH` with the company’s compiled helper JARs + use **Offline Mock Mode** for Tomcat-dependent Scripted Data Sets. |
| **Stored-Proc / DDL Datasets** | Demo `Invoice.rptdesign` runs `DROP/CREATE OR REPLACE FUNCTION` in helper datasets | Real reports may rely on pre-installed DB functions or custom schemas (`search_path`) | Enable **DDL Safety Guard** so Studio warns/blocks `DROP`/`CREATE` statements on shared staging DBs, and document any required PostgreSQL extensions/functions. |
| **Attachments & Logos (`AttachmentPath`)** | Local upload folder (`file.upload.dir`) | Network share, S3/MinIO, or server-local upload mount | Configure `AttachmentPath` in the on-site Connection Profile, or fall back to placeholder/local company logo assets in `ImageTool` shim when remote attachments aren’t mounted locally. |
| **Fonts & PDF Pagination** | macOS system fonts vs demo `"sans-serif"`, `"aakar"`, `"Cantarell"` | Linux production server TTF/OTF fonts + corporate brand fonts (different font metrics shift line breaks & page breaks!) | Copy the production server’s `/usr/share/fonts` / custom corporate TTFs into a local `BIRT_FONTS_DIR` and register them with BIRT’s font config so PDF previews match production **pixel-for-pixel**. |
| **AI Privacy, Security & Approved Providers** | Local CLI tools with personal subscriptions on demo data | Enterprise data confidentiality / PII / GDPR rules; restricted or approved LLM endpoints | 1) Keep **AI strictly opt-in** (Studio works 100% offline without AI).<br>2) Never send real customer PII or DB dumps to unapproved cloud LLMs: use **Offline Mock Data** or anonymized staging rows when using AI, or route AI Chat to a company-approved provider / local Ollama model.<br>3) Configure **Tool Approval Policies** (read-only / confirm before save). |
| **Deployment Workflow into Axelor** | Local filesystem edits | Git module PRs (`src/main/resources/reports/`) and/or Axelor UI `BirtTemplate` uploads | Verify whether teams deploy via Git module releases, `BirtTemplate` admin uploads, or both; align the **BirtTemplate Parameter Manifest** and **Preflight Checks** to the company’s release gate. |

---

## 2. Day-1 On-Site Discovery Commands

Run these read-only checks against the company’s actual Axelor report repo on day 1 to calibrate BIRT Studio immediately:

```bash
# 1. Check BIRT schema versions used across real company reports
grep -rh '<report ' /path/to/company/reports --include='*.rptdesign' | sort | uniq -c

# 2. List all Java classes / packages called inside BIRT Rhino scripts
grep -rhoE '(com\.axelor|Packages|fr\.|org\.)[A-Za-z0-9_.$]+' /path/to/company/reports --include='*.rptdesign' | sort | uniq -c | sort -rn | head -n 40

# 3. Check all custom fonts referenced in real reports
grep -rhoE '<property name="fontFamily">[^<]+' /path/to/company/reports --include='*.rptdesign' | sort | uniq -c | sort -rn

# 4. Find largest / most complex reports for performance & compatibility benchmarking
find /path/to/company/reports -name '*.rptdesign' -exec ls -lhS {} + | head -n 15

# 5. Check whether .rptlibrary, .rpttemplate, .css, or .js includes are used on site
find /path/to/company/reports \( -name '*.rptlibrary' -o -name '*.rpttemplate' -o -name '*.css' -o -name '*.js' -o -name '*.properties' \)
```

---

## 3. On-Site Rollout Checklist

- [ ] Confirm exact Axelor AOS version & embedded BIRT runtime version in production.
- [ ] Pin BIRT Studio’s runtime / Compatibility Mode to match production schema version.
- [ ] Run Day-1 Discovery Commands on real reports; log any custom Java classes, fonts, libraries, and DB drivers.
- [ ] Configure a **read-only staging Connection Profile** + **Offline Mock Mode** fixtures for top business reports (Invoices, Orders, Accounting, Stock).
- [ ] Mirror production server fonts locally and verify PDF pagination matches Axelor’s server output on 2–3 reference documents.
- [ ] Confirm IT/security policy for AI providers (approved enterprise CLI/API, local Ollama, or AI disabled for confidential datasets).
- [ ] Validate round-trip safety: edit a real report in BIRT Studio → run Preflight → test in staging Axelor (`PDF` + `XLS`/`XLSX` + `DOC`) → verify clean `git diff`.
