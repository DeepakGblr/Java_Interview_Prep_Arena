package arena;

import java.lang.reflect.Array;
import java.util.*;

/**
 * Equality used by the arena test kit. Like AssertJ's typed assertions, numbers compare by value across
 * boxed types (an int literal equals a long result), arrays compare element by element, and nested
 * collections/arrays compare deeply.
 */
public final class Compare {
  private Compare() {}

  public static boolean same(Object a, Object b) {
    if (a == b) return true;
    if (a == null || b == null) return false;
    if (a instanceof Number && b instanceof Number) return sameNumber((Number) a, (Number) b);
    if (a instanceof Character && b instanceof Number) return ((Character) a) == ((Number) b).longValue();
    if (b instanceof Character && a instanceof Number) return ((Character) b) == ((Number) a).longValue();
    if (a.getClass().isArray() || b.getClass().isArray()) {
      List<Object> la = asList(a), lb = asList(b);
      return la != null && lb != null && sameList(la, lb);
    }
    if (a instanceof List && b instanceof List) return sameList((List<?>) a, (List<?>) b);
    if (a instanceof Set && b instanceof Set) return sameSet((Set<?>) a, (Set<?>) b);
    if (a instanceof Map && b instanceof Map) return sameMap((Map<?, ?>) a, (Map<?, ?>) b);
    if (a instanceof Optional && b instanceof Optional) {
      Optional<?> oa = (Optional<?>) a, ob = (Optional<?>) b;
      return oa.isPresent() == ob.isPresent() && (!oa.isPresent() || same(oa.get(), ob.get()));
    }
    return a.equals(b);
  }

  static boolean sameNumber(Number a, Number b) {
    boolean fa = a instanceof Double || a instanceof Float, fb = b instanceof Double || b instanceof Float;
    if (a instanceof java.math.BigDecimal || b instanceof java.math.BigDecimal) return new java.math.BigDecimal(a.toString()).compareTo(new java.math.BigDecimal(b.toString())) == 0;
    if (a instanceof java.math.BigInteger || b instanceof java.math.BigInteger) return !fa && !fb && new java.math.BigInteger(a.toString()).equals(new java.math.BigInteger(b.toString()));
    if (fa || fb) {
      if (a instanceof Float || b instanceof Float) return Float.compare(a.floatValue(), b.floatValue()) == 0;
      return Double.compare(a.doubleValue(), b.doubleValue()) == 0;
    }
    return a.longValue() == b.longValue();
  }

  static boolean sameList(List<?> a, List<?> b) {
    if (a.size() != b.size()) return false;
    for (int i = 0; i < a.size(); i++) if (!same(a.get(i), b.get(i))) return false;
    return true;
  }

  static boolean sameSet(Set<?> a, Set<?> b) {
    if (a.equals(b)) return true;
    if (a.size() != b.size()) return false;
    outer:
    for (Object x : a) {
      for (Object y : b) if (same(x, y)) continue outer;
      return false;
    }
    return true;
  }

  static boolean sameMap(Map<?, ?> a, Map<?, ?> b) {
    if (a.equals(b)) return true;
    if (a.size() != b.size()) return false;
    for (Map.Entry<?, ?> e : a.entrySet()) {
      Object key = null;
      boolean found = false;
      for (Object k : b.keySet()) if (same(e.getKey(), k)) { key = k; found = true; break; }
      if (!found || !same(e.getValue(), b.get(key))) return false;
    }
    return true;
  }

  /** Arrays (primitive or object), collections and other iterables as a list; null for anything else. */
  public static List<Object> asList(Object o) {
    if (o == null) return null;
    if (o.getClass().isArray()) {
      int n = Array.getLength(o);
      List<Object> out = new ArrayList<>(n);
      for (int i = 0; i < n; i++) out.add(Array.get(o, i));
      return out;
    }
    if (o instanceof Collection) return new ArrayList<Object>((Collection<?>) o);
    if (o instanceof java.util.stream.BaseStream) {
      List<Object> out = new ArrayList<>();
      for (Iterator<?> it = ((java.util.stream.BaseStream<?, ?>) o).iterator(); it.hasNext();) out.add(it.next());
      return out;
    }
    if (o instanceof Iterable) {
      List<Object> out = new ArrayList<>();
      for (Object x : (Iterable<?>) o) out.add(x);
      return out;
    }
    if (o instanceof CharSequence) {
      List<Object> out = new ArrayList<>();
      for (char c : o.toString().toCharArray()) out.add(c);
      return out;
    }
    return null;
  }

  public static String show(Object o) {
    if (o == null) return "null";
    if (o instanceof String) return "\"" + o + "\"";
    if (o instanceof Character) return "'" + o + "'";
    if (o.getClass().isArray()) {
      List<Object> l = asList(o);
      StringBuilder sb = new StringBuilder("[");
      for (int i = 0; i < l.size(); i++) sb.append(i == 0 ? "" : ", ").append(show(l.get(i)));
      return sb.append(']').toString();
    }
    String s = String.valueOf(o);
    return s.length() > 300 ? s.substring(0, 300) + "…" : s;
  }
}
