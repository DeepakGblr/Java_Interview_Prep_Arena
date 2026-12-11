# ADR-0011: Serve our own Java compiler to the browser JVM

- Status: Accepted
- Date: 2026-12-09

## Context
Coding answers never ran for users: the runner asked CheerpJ's Java 21 runtime for `com.sun.tools.javac.Main`, but CheerpJ's runtimes don't include a compiler, so the start-up probe failed on every device. Leaning Technologies' own JavaFiddle runs on CheerpJ's Java 8 runtime and puts JDK 8's `tools.jar` on the classpath.

## Decision
- Serve compilers from this site (`public/compiler/`, visible to CheerpJ as `/app/…`), and try three modes in order, remembering the first that works:
  1. **Java 21 + Eclipse Compiler for Java (ECJ)**. ECJ is pure Java, supports the latest language level, and is built from Eclipse's source (EPL-2.0).
  2. **Java 17 + ECJ** (`-17`).
  3. **Java 8 + JDK 8 javac**: JavaFiddle's `tools.jar`, the proven setup.
- ECJ on Java 9+ reads JDK classes from the module image (`jrt:/`), which a browser JVM may not provide. A small wrapper (`arena.ArenaCompiler`, `tools/ecj-wrapper`) falls back to `jdk21-api.jar` (java.* and javax.* classes) when `jrt:/` is unavailable.
- `runner.html` reports every stage (download, start, compile, run) with timings, and **Settings → Java runtime** shows them. A blocked CDN download is reported as such and stops the fallback chain.
- Jars are not precached by the service worker. CheerpJ fetches them on demand.

## Verification
We can't run CheerpJ in CI (its CDN is unreachable there). The end-to-end tests therefore replace only the CheerpJ loader with a stand-in that forwards `cheerpjRunMain` to a local JVM, mapping `/app/` to the built site. This exercises the real runner page, the real jars and every compiler argument:
- the Java 21 path;
- the Java 17 fallback with the API jar forced;
- the blocked-download path;
- the Coding page running real tests.

The first check in a real browser is still **Settings → Java runtime → Run check**.

## Consequences
- About 9.5 MB of jars for the main modes (ECJ 2.9 MB, API 6.6 MB), plus an 18 MB Java 8 fallback. All are fetched lazily by CheerpJ.
- `tools-jdk8.jar` is an Oracle JDK 8 component, as shipped by JavaFiddle. It's fine for personal use; remove it before any commercial redistribution.
