#!/usr/bin/env bash
# Rebuilds the jars in public/compiler/ that the in-browser Java runtime (CheerpJ) loads from this site.
# Needs a JDK 21 and git. Usage: scripts/build-compiler-assets.sh [work-dir]
#
#   ecj.jar            Eclipse Compiler for Java (EPL-2.0), built from eclipse-jdt/eclipse.jdt.core, plus
#                      arena.ArenaCompiler (tools/ecj-wrapper), which falls back to jdk21-api.jar when the
#                      browser JVM has no jrt:/ module image.
#   jdk21-api.jar      java.* and javax.* classes of java.base + java.logging from the local JDK 21
#                      (GPLv2 with the Classpath Exception), used only as compile-time API.
#   arena-testkit.jar  tools/testkit: minimal stand-ins for the JUnit 5/4 annotations and AssertJ assertions
#                      used by imported exercises, and the test runner (built for Java 8 so every mode can use it).
#   tools-jdk8.jar     not rebuilt here: JDK 8's tools.jar as shipped by Leaning Tech's JavaFiddle
#                      (github.com/leaningtech/javafiddle, static/tools.jar). Last-resort Java 8 mode only.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="${1:-$(mktemp -d)}"
OUT="$ROOT/public/compiler"
mkdir -p "$OUT" "$WORK"

echo "== ECJ from source"
if [ ! -d "$WORK/jdt" ]; then
  git clone -q --depth 1 --filter=blob:none --sparse https://github.com/eclipse-jdt/eclipse.jdt.core.git "$WORK/jdt"
  git -C "$WORK/jdt" sparse-checkout set org.eclipse.jdt.core.compiler.batch
fi
SRC="$WORK/jdt/org.eclipse.jdt.core.compiler.batch"
rm -rf "$WORK/ecj-classes" && mkdir -p "$WORK/ecj-classes"
grep -rl "org.apache.tools" "$SRC/src" > "$WORK/ant.txt" || true
find "$SRC/src" -name "*.java" | grep -v -F -f "$WORK/ant.txt" > "$WORK/srcs.txt"
javac -nowarn -encoding UTF-8 -source 17 -target 17 --patch-module "java.compiler=$SRC/lib/javax23api.jar" -d "$WORK/ecj-classes" @"$WORK/srcs.txt"
(cd "$SRC/src" && find . -type f ! -name "*.java" -exec cp --parents {} "$WORK/ecj-classes/" \;)
cp "$SRC/about.html" "$WORK/ecj-classes/"
javac -nowarn -source 17 -target 17 -cp "$WORK/ecj-classes" -d "$WORK/ecj-classes" "$ROOT/tools/ecj-wrapper/arena/ArenaCompiler.java"
COMMIT="$(git -C "$WORK/jdt" rev-parse --short HEAD)"
printf "Main-Class: org.eclipse.jdt.internal.compiler.batch.Main\nImplementation-Title: Eclipse Compiler for Java (eclipse-jdt/eclipse.jdt.core@%s) + arena wrapper\nImplementation-License: EPL-2.0\n" "$COMMIT" > "$WORK/manifest.txt"
rm -f "$OUT/ecj.jar" && jar --create --file "$OUT/ecj.jar" --manifest "$WORK/manifest.txt" -C "$WORK/ecj-classes" .

echo "== JDK API jar"
JH="$(dirname "$(dirname "$(readlink -f "$(command -v java)")")")"
rm -rf "$WORK/jx" "$WORK/api" && mkdir -p "$WORK/api"
jimage extract --dir "$WORK/jx" --include "regex:/(java.base|java.logging)/.*" "$JH/lib/modules"
cp -r "$WORK/jx/java.base/"* "$WORK/api/" && cp -r "$WORK/jx/java.logging/"* "$WORK/api/"
rm -f "$OUT/jdk21-api.jar" && jar --create --file "$OUT/jdk21-api.jar" -C "$WORK/api" java -C "$WORK/api" javax

echo "== test kit"
rm -rf "$WORK/tk" && mkdir -p "$WORK/tk"
javac -nowarn --release 8 -d "$WORK/tk" $(find "$ROOT/tools/testkit/src" -name "*.java")
rm -f "$OUT/arena-testkit.jar" && jar --create --file "$OUT/arena-testkit.jar" -C "$WORK/tk" .

ls -la "$OUT"
