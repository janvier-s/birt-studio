#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BIRT_ENGINE="${BIRT_ENGINE:-/Users/Janvier/Work/50-59-tools/54-eclipse/.tools/birt-runtime-4.26.0/ReportEngine}"
ECLIPSE_PLUGINS="/Applications/Eclipse Java.app/Contents/Eclipse/plugins"

ECLIPSE_JAVA=$(find "$ECLIPSE_PLUGINS" -maxdepth 4 -path "*justj*/jre/bin/java" -type f 2>/dev/null | head -n 1 || true)
ECJ_JAR=$(find "$ECLIPSE_PLUGINS" -maxdepth 2 -name "org.eclipse.jdt.core.compiler.batch_*.jar" -type f 2>/dev/null | head -n 1 || true)

if [[ -z "$ECLIPSE_JAVA" || -z "$ECJ_JAR" ]]; then
  echo "Could not locate Eclipse JDK 25 or ECJ batch compiler in $ECLIPSE_PLUGINS" >&2
  exit 1
fi

# Another folder keeps a running app safe while developing
OUT_DIR="${BIRT_DAEMON_BUILD:-$ROOT/daemon/build}"
rm -rf "$OUT_DIR/birtstudio" "$OUT_DIR/com/axelor" "$OUT_DIR/META-INF" "$OUT_DIR/plugin.xml"
mkdir -p "$OUT_DIR"

CP=$(printf '%s:' "$BIRT_ENGINE"/lib/*.jar)
CP="${CP%:}"

echo "Compiling Java BIRT daemon with ECJ (JDK 25)..."
"$ECLIPSE_JAVA" -jar "$ECJ_JAR" \
  -21 -nowarn \
  -cp "$CP" \
  -d "$OUT_DIR" \
  "$ROOT/daemon/src/com/axelor/report/tool/ImageTool.java" \
  "$ROOT/daemon/src/com/axelor/i18n/I18n.java" \
  "$ROOT/daemon/src/birtstudio/Json.java" \
  "$ROOT/daemon/src/birtstudio/TableGrid.java" \
  "$ROOT/daemon/src/birtstudio/DataSqlGuard.java" \
  "$ROOT/daemon/src/birtstudio/DataMockGenerator.java" \
  "$ROOT/daemon/src/birtstudio/DataPreviewService.java" \
  "$ROOT/daemon/src/birtstudio/DataBindings.java" \
  "$ROOT/daemon/src/birtstudio/DataService.java" \
  "$ROOT/daemon/src/birtstudio/ExpressionService.java" \
  "$ROOT/daemon/src/birtstudio/StructureService.java" \
  "$ROOT/daemon/src/birtstudio/FontService.java" \
  "$ROOT/daemon/src/birtstudio/ComputeRunner.java" \
  "$ROOT/daemon/src/birtstudio/ScriptLimit.java" \
  "$ROOT/daemon/src/birtstudio/RenderProblems.java" \
  "$ROOT/daemon/src/birtstudio/AxelorRender.java" \
  "$ROOT/daemon/src/birtstudio/AxelorCredentials.java" \
  "$ROOT/daemon/src/birtstudio/RenderJob.java" \
  "$ROOT/daemon/src/birtstudio/ReportVersion.java" \
  "$ROOT/daemon/src/birtstudio/ReportTrust.java" \
  "$ROOT/daemon/src/birtstudio/References.java" \
  "$ROOT/daemon/src/birtstudio/Renames.java" \
  "$ROOT/daemon/src/birtstudio/StyleService.java" \
  "$ROOT/daemon/src/birtstudio/StyleOrigin.java" \
  "$ROOT/daemon/src/birtstudio/Clipboard.java" \
  "$ROOT/daemon/src/birtstudio/PageModels.java" \
  "$ROOT/daemon/src/birtstudio/Calculations.java" \
  "$ROOT/daemon/src/birtstudio/FileWatch.java" \
  "$ROOT/daemon/src/birtstudio/ParameterService.java" \
  "$ROOT/daemon/src/birtstudio/ParameterList.java" \
  "$ROOT/daemon/src/birtstudio/MappedPdfEmitter.java" \
  "$ROOT/daemon/src/birtstudio/Engines.java" \
  "$ROOT/daemon/src/birtstudio/LocalAccess.java" \
  "$ROOT/daemon/src/birtstudio/Http.java" \
  "$ROOT/daemon/src/birtstudio/OpenReport.java" \
  "$ROOT/daemon/src/birtstudio/ReportFiles.java" \
  "$ROOT/daemon/src/birtstudio/SlowWork.java" \
  "$ROOT/daemon/src/birtstudio/ReportSnapshot.java" \
  "$ROOT/daemon/src/birtstudio/DiagnosticsService.java" \
  "$ROOT/daemon/src/birtstudio/ElementInspector.java" \
  "$ROOT/daemon/src/birtstudio/ElementBatches.java" \
  "$ROOT/daemon/src/birtstudio/ElementEdits.java" \
  "$ROOT/daemon/src/birtstudio/ElementPlaces.java" \
  "$ROOT/daemon/src/birtstudio/TableOps.java" \
  "$ROOT/daemon/src/birtstudio/ElementImage.java" \
  "$ROOT/daemon/src/birtstudio/ReportRender.java" \
  "$ROOT/daemon/src/birtstudio/ReportRoutes.java" \
  "$ROOT/daemon/src/birtstudio/ElementRoutes.java" \
  "$ROOT/daemon/src/birtstudio/DesignRoutes.java" \
  "$ROOT/daemon/src/birtstudio/DatabaseSchemaService.java" \
  "$ROOT/daemon/src/birtstudio/DatasetRules.java" \
  "$ROOT/daemon/src/birtstudio/PageVariableService.java" \
  "$ROOT/daemon/src/birtstudio/DataRoutes.java" \
  "$ROOT/daemon/src/birtstudio/RenderRoutes.java" \
  "$ROOT/daemon/src/birtstudio/BirtDaemon.java"

# Registers the PDF emitter with the BIRT engine
cp -R "$ROOT/daemon/resources/." "$OUT_DIR/"

echo "Compiled cleanly to $OUT_DIR"
