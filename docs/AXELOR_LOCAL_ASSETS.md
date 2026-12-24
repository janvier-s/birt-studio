# Local Axelor Demo Test Assets (Staged for BIRT Studio Dev)

> **Environment Note:** These assets were extracted from the local **Axelor ERP 9.1.15 demo stack** (`81.03-axelor-open-suite`, Kiri compose). They are for local development & testing only; see [ON_SITE_HANDOFF.md](ON_SITE_HANDOFF.md) when transitioning to the real work environment.

---

## 1. Staged Files in This Repo

| Asset | Path | Source | Purpose |
|---|---|---|---|
| **PostgreSQL JDBC Driver** | `drivers/postgresql-42.7.14.jar` | `axelor-erp-9.1.15.war` (`WEB-INF/lib/`) | Add `drivers/*` to `scripts/start-daemon.sh` classpath so `BirtDaemon` can execute Axelor JDBC datasets (`org.postgresql.Driver`) and `IConnectionFactory.PASS_IN_CONNECTION`. |
| **Axelor BIRT Font Pack** | `fonts/axelor-dejavu/` (12 TTFs + `fontsConfig.xml` + `LICENSE`) | `axelor-core-8.2.7.jar` (`com/axelor/report/fonts/`) | Exact font mapping used by Axelor (`serif → DejaVu Serif`, `sans-serif → DejaVu Sans`, `monospace → DejaVu Sans Mono`). Wire via `EngineConfig.setFontConfig(...)` (pointing `<font-paths>` at `fonts/axelor-dejavu`) so PDF line wraps & pagination match Axelor ERP. |

> **Git hygiene note:** Consider whether `drivers/*.jar` and `fonts/axelor-dejavu/*.ttf` should be committed or `.gitignore`d with a helper script once wired into `scripts/start-daemon.sh`.

---

## 2. Exact Axelor Runtime Signatures (from `javap` on `axelor-core-8.2.7.jar`)

Use these exact signatures for the lightweight Axelor shim in `daemon/src/com/axelor/`:

```java
// com/axelor/report/tool/ImageTool.java
public class ImageTool {
  public static byte[] getImageBytes(Long fileId);
  public static byte[] getImageBytes(Long fileId, boolean resizeOrFallback);
  // Tip: also provide Object/Number overloads or handle null safely for Rhino JS calls
  // e.g. com.axelor.report.tool.ImageTool.getImageBytes(row["logo_id"], true)
  // Live DB lookup: SELECT file_path FROM meta_file WHERE id = ?  -> read from AttachmentPath
  // Offline fallback: return a clean placeholder PNG when no DB/file is available
}

// com/axelor/i18n/I18n.java
public final class I18n {
  public static java.util.ResourceBundle getBundle();
  public static java.util.ResourceBundle getBundle(java.util.Locale locale);
  public static String get(String key);
  public static String get(String key, String context, int count);
  // Live DB lookup: SELECT message_value FROM meta_translation WHERE message_key = ? AND language = ?
  // Offline fallback: return key
}
```

---

## 3. Local Axelor ERP Demo Stack Details

* **Axelor ERP Version:** `9.1.15` (`axelor-core-8.2.7`)
* **Embedded BIRT Engine in Axelor ERP 9.1.15:** **BIRT `4.23.0`** (`org.eclipse.birt.report.engine-4.23.0.jar`, `uk.co.spudsoft.birt.emitters.excel-4.23.0.jar`, `org.eclipse.birt.report.item.crosstab.core-4.23.0.jar`)
  * *Important:* Even though BIRT Studio runs BIRT `4.26.0` (`3.2.28`), Axelor 9.1.15 embeds **4.23.0** and ships reports at schema `3.2.27` / `3.2.23`, confirming why **schema version pinning** on Save is essential.
* **Kiri Compose Stack (`81.03-axelor-open-suite/compose.yaml`):**
  * App: `aos-app-1` (`http://127.0.0.1:8080`)
  * DB: `aos-db-1` (`postgres:16`), database `axelor-open-suite`, user `axelor`, password `axelor`
  * Upload dir inside container: `/data/files` (`files` volume)
  * **Port exposure note:** `db` does not publish `5432` to the host by default. To render live from host-side BIRT Studio, add `ports: ["127.0.0.1:5432:5432"]` to `db` in `compose.yaml` (or forward `5432`) and connect with a read-only `Connection` (`conn.setReadOnly(true)`).
* **Sample Demo Records Verified in `aos-db-1`:**
  * `account_invoice`: **14 invoices** (e.g. `id=2` `FC260001`, validated customer invoice `status_select=3`, `operation_type_select=3`; `id=3` `FC260002`; `id=4` `FC260003`; `id=5` `FC260004`).
  * `meta_file`: columns `id`, `file_name`, `file_path` (e.g. `id=5` → `app-studio.png`).
* **Fonts check on local macOS:**
  * `DejaVu Sans`, `Arial`, `Helvetica` are installed locally, whereas `"aakar"` (15× in AOS) and `"Cantarell"` (1×) are Linux-only, confirming why `fonts/axelor-dejavu/` + Preflight missing-font checks matter.
