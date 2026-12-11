package arena;

import java.io.File;
import java.io.PrintWriter;
import java.net.URI;
import java.nio.file.FileSystems;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.List;

import org.eclipse.jdt.internal.compiler.batch.FileSystem.Classpath;
import org.eclipse.jdt.internal.compiler.batch.Main;

/**
 * Java Interview Arena wrapper around the Eclipse batch compiler (ECJ) for in-browser use with CheerpJ.
 *
 * ECJ normally reads the JDK's own classes from the running JVM's module image (jrt:/). A browser JVM may not
 * provide one, so this wrapper accepts {@code --arena-platform <jar>}: a jar of the JDK's public API classes that
 * is used instead whenever jrt:/ is unavailable ({@code --arena-platform-force} always uses it).
 * {@code --arena-verbose} prints which source was used, for the runtime diagnostics page.
 */
public final class ArenaCompiler extends Main {
  private final String platformJar;
  private final boolean force;
  private final boolean verbose;

  private ArenaCompiler(PrintWriter out, PrintWriter err, String platformJar, boolean force, boolean verbose) {
    super(out, err, false);
    this.platformJar = platformJar;
    this.force = force;
    this.verbose = verbose;
  }

  static boolean jrtAvailable() {
    try {
      var fs = FileSystems.getFileSystem(URI.create("jrt:/"));
      return Files.exists(fs.getPath("/modules/java.base/java/lang/Object.class"));
    } catch (Throwable t) {
      return false;
    }
  }

  @Override
  protected ArrayList<Classpath> handleBootclasspath(ArrayList<String> bootclasspaths, String customEncoding) {
    boolean explicit = bootclasspaths != null && !bootclasspaths.isEmpty();
    if (!explicit && platformJar != null && (force || !jrtAvailable())) {
      if (verbose) System.err.println("[arena] JDK classes from " + platformJar);
      ArrayList<String> mine = new ArrayList<>();
      mine.add(platformJar);
      return super.handleBootclasspath(mine, customEncoding);
    }
    if (verbose) System.err.println("[arena] JDK classes from the runtime image (jrt:/)");
    return super.handleBootclasspath(bootclasspaths, customEncoding);
  }

  public static void main(String[] argv) {
    String platform = null;
    boolean force = false;
    boolean verbose = false;
    List<String> rest = new ArrayList<>();
    for (int i = 0; i < argv.length; i++) {
      switch (argv[i]) {
        case "--arena-platform" -> platform = argv[++i];
        case "--arena-platform-force" -> force = true;
        case "--arena-verbose" -> verbose = true;
        default -> rest.add(argv[i]);
      }
    }
    if (platform != null && !new File(platform).exists() && verbose) System.err.println("[arena] platform jar not found: " + platform);
    PrintWriter out = new PrintWriter(System.out, true);
    PrintWriter err = new PrintWriter(System.err, true);
    boolean ok = new ArenaCompiler(out, err, platform, force, verbose).compile(rest.toArray(new String[0]));
    out.flush();
    err.flush();
    System.exit(ok ? 0 : 1);
  }
}
