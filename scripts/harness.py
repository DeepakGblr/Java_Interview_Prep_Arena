"""Python mirror of src/exec/harness.ts buildCodingHarness, used by the import scripts to verify questions.
Keep in sync with the TypeScript version (a unit test compares their output)."""


def harness_main(p):
    cases = '\n'.join(f'''    try {{
      Object expected = ({t['expected']});
      Object actual = new Solution().{p['methodName']}({t['args']});
      System.out.println("@@CASE {i} " + (same(expected, actual) ? "PASS" : "FAIL") + " " + show(actual) + " @@EXP " + show(expected));
    }} catch (Throwable t) {{
      System.out.println("@@CASE {i} ERROR " + t);
    }}''' for i, t in enumerate(p['tests']))
    double = 'true' if p.get('compare') == 'double' else 'false'
    return f'''import java.util.*;

public class Main {{
  static final boolean DOUBLE_MODE = {double};

  static String show(Object o) {{
    String s = Arrays.deepToString(new Object[] {{ o }});
    return s.substring(1, s.length() - 1).replace('\\n', ' ');
  }}

  static boolean same(Object a, Object b) {{
    if (DOUBLE_MODE && a instanceof Number && b instanceof Number) {{
      return Math.abs(((Number) a).doubleValue() - ((Number) b).doubleValue()) < 1e-6;
    }}
    return Objects.deepEquals(a, b);
  }}

  public static void main(String[] args) {{
{cases}
    System.out.println("@@DONE");
  }}
}}
'''
