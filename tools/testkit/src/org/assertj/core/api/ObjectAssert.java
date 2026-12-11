package org.assertj.core.api;

import arena.Compare;
import java.util.*;
import java.util.function.Consumer;
import java.util.function.Predicate;
import org.assertj.core.data.Offset;

/**
 * Arena test kit: one assertion type covering the AssertJ methods Exercism's Java tests use. Works on any
 * value (numbers, strings, arrays, collections, maps, optionals); unsupported combinations fail with a
 * clear message rather than compiling to something wrong.
 */
public class ObjectAssert<T> {
  protected final T actual;
  private String description = "";

  public ObjectAssert(T actual) { this.actual = actual; }

  // ---- description ----
  public ObjectAssert<T> as(String text, Object... args) { description = String.format(text, args) + " ==> "; return this; }
  public ObjectAssert<T> describedAs(String text, Object... args) { return as(text, args); }
  public ObjectAssert<T> withFailMessage(String text, Object... args) { return as(text, args); }
  public ObjectAssert<T> overridingErrorMessage(String text, Object... args) { return as(text, args); }

  protected AssertionError fail(String message) { return new AssertionError(description + message); }
  private String a() { return Compare.show(actual); }

  // ---- equality ----
  public ObjectAssert<T> isEqualTo(Object expected) {
    if (!Compare.same(expected, actual)) throw fail("expected " + Compare.show(expected) + " but was " + a());
    return this;
  }
  public ObjectAssert<T> isNotEqualTo(Object other) {
    if (Compare.same(other, actual)) throw fail("expected a value other than " + Compare.show(other));
    return this;
  }
  public ObjectAssert<T> isDeepEqualTo(Object expected) { return isEqualTo(expected); }
  public ObjectAssert<T> isEqualTo(Number expected, Offset<?> offset) { return isCloseTo(expected, offset); }
  public ObjectAssert<T> isEqualToIgnoringCase(String expected) {
    if (!(actual instanceof CharSequence) || !actual.toString().equalsIgnoreCase(expected)) throw fail("expected (ignoring case) \"" + expected + "\" but was " + a());
    return this;
  }
  public ObjectAssert<T> isSameAs(Object o) { if (actual != o) throw fail("expected the same instance as " + Compare.show(o)); return this; }
  public ObjectAssert<T> isNotSameAs(Object o) { if (actual == o) throw fail("expected a different instance"); return this; }
  public ObjectAssert<T> isNull() { if (actual != null) throw fail("expected null but was " + a()); return this; }
  public ObjectAssert<T> isNotNull() { if (actual == null) throw fail("expected a value but was null"); return this; }
  public ObjectAssert<T> isIn(Object... values) {
    for (Object v : values) if (Compare.same(v, actual)) return this;
    throw fail(a() + " is not one of " + Arrays.toString(values));
  }
  public ObjectAssert<T> isIn(Iterable<?> values) {
    for (Object v : values) if (Compare.same(v, actual)) return this;
    throw fail(a() + " is not one of " + values);
  }
  public ObjectAssert<T> isNotIn(Object... values) {
    for (Object v : values) if (Compare.same(v, actual)) throw fail(a() + " should not be one of " + Arrays.toString(values));
    return this;
  }
  public ObjectAssert<T> isInstanceOf(Class<?> type) { if (!type.isInstance(actual)) throw fail("expected an instance of " + type.getSimpleName() + " but was " + (actual == null ? "null" : actual.getClass().getSimpleName())); return this; }
  public ObjectAssert<T> isNotInstanceOf(Class<?> type) { if (type.isInstance(actual)) throw fail("expected not to be a " + type.getSimpleName()); return this; }
  public ObjectAssert<T> isExactlyInstanceOf(Class<?> type) { if (actual == null || actual.getClass() != type) throw fail("expected exactly " + type.getSimpleName()); return this; }
  public ObjectAssert<T> matches(Predicate<? super T> p) { if (!p.test(actual)) throw fail(a() + " does not match the condition"); return this; }
  public ObjectAssert<T> satisfies(Consumer<? super T> c) { c.accept(actual); return this; }

  // ---- booleans ----
  public ObjectAssert<T> isTrue() { if (!Boolean.TRUE.equals(actual)) throw fail("expected true but was " + a()); return this; }
  public ObjectAssert<T> isFalse() { if (!Boolean.FALSE.equals(actual)) throw fail("expected false but was " + a()); return this; }

  // ---- numbers ----
  private double num() {
    if (actual instanceof Number) return ((Number) actual).doubleValue();
    if (actual instanceof Character) return (Character) actual;
    throw fail("expected a number but was " + a());
  }
  @SuppressWarnings({"unchecked", "rawtypes"})
  private int cmp(Object other) {
    if ((actual instanceof Number || actual instanceof Character) && (other instanceof Number || other instanceof Character)) {
      double x = num(), y = other instanceof Character ? (Character) other : ((Number) other).doubleValue();
      return Double.compare(x, y);
    }
    if (actual instanceof Comparable) return ((Comparable) actual).compareTo(other);
    throw fail(a() + " cannot be compared");
  }
  public ObjectAssert<T> isGreaterThan(Object o) { if (cmp(o) <= 0) throw fail("expected " + a() + " > " + o); return this; }
  public ObjectAssert<T> isGreaterThanOrEqualTo(Object o) { if (cmp(o) < 0) throw fail("expected " + a() + " >= " + o); return this; }
  public ObjectAssert<T> isLessThan(Object o) { if (cmp(o) >= 0) throw fail("expected " + a() + " < " + o); return this; }
  public ObjectAssert<T> isLessThanOrEqualTo(Object o) { if (cmp(o) > 0) throw fail("expected " + a() + " <= " + o); return this; }
  public ObjectAssert<T> isBetween(Object lo, Object hi) { if (cmp(lo) < 0 || cmp(hi) > 0) throw fail("expected " + a() + " between " + lo + " and " + hi); return this; }
  public ObjectAssert<T> isZero() { if (num() != 0) throw fail("expected 0 but was " + a()); return this; }
  public ObjectAssert<T> isNotZero() { if (num() == 0) throw fail("expected non-zero"); return this; }
  public ObjectAssert<T> isOne() { if (num() != 1) throw fail("expected 1 but was " + a()); return this; }
  public ObjectAssert<T> isPositive() { if (num() <= 0) throw fail("expected positive but was " + a()); return this; }
  public ObjectAssert<T> isNegative() { if (num() >= 0) throw fail("expected negative but was " + a()); return this; }
  public ObjectAssert<T> isNotNegative() { if (num() < 0) throw fail("expected >= 0 but was " + a()); return this; }
  public ObjectAssert<T> isCloseTo(Number expected, Offset<?> offset) {
    if (Math.abs(num() - expected.doubleValue()) > offset.value.doubleValue()) throw fail("expected " + a() + " to be close to " + expected + " (within " + offset.value + ")");
    return this;
  }
  public ObjectAssert<T> isCloseTo(Number expected, org.assertj.core.data.Percentage pct) {
    double tol = Math.abs(expected.doubleValue()) * pct.value / 100.0;
    if (Math.abs(num() - expected.doubleValue()) > tol) throw fail("expected " + a() + " to be within " + pct.value + "% of " + expected);
    return this;
  }

  // ---- strings ----
  private String str() { if (!(actual instanceof CharSequence)) throw fail("expected text but was " + a()); return actual.toString(); }
  public ObjectAssert<T> startsWith(String p) { if (!str().startsWith(p)) throw fail(a() + " does not start with \"" + p + "\""); return this; }
  public ObjectAssert<T> endsWith(String p) { if (!str().endsWith(p)) throw fail(a() + " does not end with \"" + p + "\""); return this; }
  public ObjectAssert<T> matches(String regex) { if (!str().matches(regex)) throw fail(a() + " does not match /" + regex + "/"); return this; }
  public ObjectAssert<T> containsPattern(String regex) { if (!java.util.regex.Pattern.compile(regex).matcher(str()).find()) throw fail(a() + " does not contain /" + regex + "/"); return this; }
  public ObjectAssert<T> isBlank() { if (!str().trim().isEmpty()) throw fail("expected blank but was " + a()); return this; }
  public ObjectAssert<T> isNotBlank() { if (str().trim().isEmpty()) throw fail("expected text but was blank"); return this; }
  public ObjectAssert<T> hasLineCount(int n) { int c = str().isEmpty() ? 0 : str().split("\\R", -1).length; if (c != n) throw fail("expected " + n + " lines but was " + c); return this; }

  // ---- collections, arrays, maps, strings (size / content) ----
  private List<Object> cached;
  private List<Object> items() {
    if (cached != null) return cached;
    if (actual instanceof Map) return new ArrayList<Object>(((Map<?, ?>) actual).entrySet());
    List<Object> l = cached = Compare.asList(actual); // streams can only be read once
    if (l == null) throw fail("expected a collection, array or text but was " + a());
    return l;
  }
  private int size() {
    if (actual instanceof Map) return ((Map<?, ?>) actual).size();
    if (actual instanceof CharSequence) return ((CharSequence) actual).length();
    return items().size();
  }
  public ObjectAssert<T> isEmpty() {
    if (actual instanceof Optional) { if (((Optional<?>) actual).isPresent()) throw fail("expected an empty Optional but was " + a()); return this; }
    if (size() != 0) throw fail("expected empty but was " + a());
    return this;
  }
  public ObjectAssert<T> isNotEmpty() {
    if (actual instanceof Optional) { if (!((Optional<?>) actual).isPresent()) throw fail("expected a value but Optional was empty"); return this; }
    if (size() == 0) throw fail("expected not empty");
    return this;
  }
  public ObjectAssert<T> isNullOrEmpty() { if (actual != null) isEmpty(); return this; }
  public ObjectAssert<T> hasSize(int n) { if (size() != n) throw fail("expected size " + n + " but was " + size() + ": " + a()); return this; }
  public ObjectAssert<T> hasSizeGreaterThan(int n) { if (size() <= n) throw fail("expected size > " + n + " but was " + size()); return this; }
  public ObjectAssert<T> hasSizeGreaterThanOrEqualTo(int n) { if (size() < n) throw fail("expected size >= " + n + " but was " + size()); return this; }
  public ObjectAssert<T> hasSizeLessThan(int n) { if (size() >= n) throw fail("expected size < " + n + " but was " + size()); return this; }
  public ObjectAssert<T> hasSizeBetween(int lo, int hi) { if (size() < lo || size() > hi) throw fail("expected size between " + lo + " and " + hi); return this; }
  public ObjectAssert<T> hasSameSizeAs(Object other) {
    List<Object> o = Compare.asList(other);
    int n = other instanceof Map ? ((Map<?, ?>) other).size() : o == null ? -1 : o.size();
    if (size() != n) throw fail("expected size " + n + " but was " + size());
    return this;
  }

  private static boolean has(List<Object> list, Object x) { for (Object y : list) if (Compare.same(x, y)) return true; return false; }
  private static List<Object> args(Object[] values) {
    // a single primitive-array argument means "these elements" (AssertJ's int[]/long[]... overloads spread them)
    if (values != null && values.length == 1 && values[0] != null && values[0].getClass().isArray() && values[0].getClass().getComponentType().isPrimitive()) return Compare.asList(values[0]);
    return values == null ? Collections.singletonList(null) : Arrays.asList(values);
  }

  public ObjectAssert<T> contains(Object... values) {
    if (actual instanceof CharSequence) {
      for (Object v : values) if (!str().contains(String.valueOf(v))) throw fail(a() + " does not contain \"" + v + "\"");
      return this;
    }
    if (actual instanceof Optional) return hasValue(values.length == 1 ? values[0] : null);
    List<Object> list = items();
    for (Object v : args(values)) if (!has(list, v)) throw fail(a() + " does not contain " + Compare.show(v));
    return this;
  }
  public ObjectAssert<T> containsAll(Iterable<?> values) { for (Object v : values) contains(v); return this; }
  public ObjectAssert<T> containsAnyOf(Object... values) { for (Object v : args(values)) if (has(items(), v)) return this; throw fail(a() + " contains none of " + Arrays.toString(values)); }
  public ObjectAssert<T> doesNotContain(Object... values) {
    if (actual instanceof CharSequence) {
      for (Object v : values) if (str().contains(String.valueOf(v))) throw fail(a() + " should not contain \"" + v + "\"");
      return this;
    }
    for (Object v : args(values)) if (has(items(), v)) throw fail(a() + " should not contain " + Compare.show(v));
    return this;
  }
  public ObjectAssert<T> containsOnly(Object... values) {
    List<Object> list = items(), want = args(values);
    for (Object x : list) if (!has(want, x)) throw fail(a() + " contains unexpected " + Compare.show(x));
    for (Object v : want) if (!has(list, v)) throw fail(a() + " does not contain " + Compare.show(v));
    return this;
  }
  public ObjectAssert<T> containsOnlyOnce(Object... values) {
    List<Object> list = items();
    for (Object v : args(values)) { int c = 0; for (Object x : list) if (Compare.same(v, x)) c++; if (c != 1) throw fail(Compare.show(v) + " appears " + c + " times"); }
    return this;
  }
  public ObjectAssert<T> containsExactly(Object... values) {
    List<Object> want = args(values);
    if (!Compare.same(want, items())) throw fail("expected exactly " + Compare.show(want.toArray()) + " but was " + a());
    return this;
  }
  public ObjectAssert<T> containsExactlyElementsOf(Iterable<?> values) { return containsExactly(Compare.asList(values).toArray()); }
  public ObjectAssert<T> containsExactlyInAnyOrder(Object... values) {
    List<Object> want = new ArrayList<>(args(values)), got = new ArrayList<>(items());
    if (want.size() != got.size()) throw fail("expected (any order) " + Compare.show(want.toArray()) + " but was " + a());
    for (Object w : want) {
      boolean found = false;
      for (Iterator<Object> it = got.iterator(); it.hasNext();) if (Compare.same(w, it.next())) { it.remove(); found = true; break; }
      if (!found) throw fail("expected (any order) " + Compare.show(want.toArray()) + " but was " + a());
    }
    return this;
  }
  public ObjectAssert<T> containsExactlyInAnyOrderElementsOf(Iterable<?> values) { return containsExactlyInAnyOrder(Compare.asList(values).toArray()); }
  public ObjectAssert<T> hasSameElementsAs(Iterable<?> values) { return containsOnly(Compare.asList(values).toArray()); }
  public ObjectAssert<T> containsSequence(Object... values) {
    List<Object> list = items(), seq = args(values);
    for (int i = 0; i + seq.size() <= list.size(); i++) if (Compare.same(list.subList(i, i + seq.size()), seq)) return this;
    throw fail(a() + " does not contain the sequence " + seq);
  }
  public ObjectAssert<T> startsWith(Object... values) {
    List<Object> list = items(), p = args(values);
    if (list.size() < p.size() || !Compare.same(list.subList(0, p.size()), p)) throw fail(a() + " does not start with " + p);
    return this;
  }
  public ObjectAssert<T> isSorted() {
    List<Object> list = items();
    for (int i = 1; i < list.size(); i++) if (new ObjectAssert<>(list.get(i - 1)).cmp(list.get(i)) > 0) throw fail(a() + " is not sorted");
    return this;
  }
  public ObjectAssert<T> doesNotHaveDuplicates() {
    List<Object> list = items();
    for (int i = 0; i < list.size(); i++) for (int j = i + 1; j < list.size(); j++) if (Compare.same(list.get(i), list.get(j))) throw fail(a() + " has duplicates");
    return this;
  }
  List<Object> elements() { return items(); }
  public ObjectAssert<Object> first() { List<Object> l = items(); if (l.isEmpty()) throw fail("empty"); return new ObjectAssert<>(l.get(0)); }
  public ObjectAssert<Object> last() { List<Object> l = items(); if (l.isEmpty()) throw fail("empty"); return new ObjectAssert<>(l.get(l.size() - 1)); }
  public ObjectAssert<Object> element(int i) { return new ObjectAssert<>(items().get(i)); }
  public ObjectAssert<Object> singleElement() { List<Object> l = items(); if (l.size() != 1) throw fail("expected one element but was " + a()); return new ObjectAssert<>(l.get(0)); }

  // ---- maps ----
  private Map<?, ?> map() { if (!(actual instanceof Map)) throw fail("expected a map but was " + a()); return (Map<?, ?>) actual; }
  private Object findKey(Object k) { for (Object x : map().keySet()) if (Compare.same(k, x)) return x; return NONE; }
  private static final Object NONE = new Object();
  public ObjectAssert<T> containsKey(Object k) { if (findKey(k) == NONE) throw fail(a() + " has no key " + Compare.show(k)); return this; }
  public ObjectAssert<T> containsKeys(Object... ks) { for (Object k : ks) containsKey(k); return this; }
  public ObjectAssert<T> doesNotContainKey(Object k) { if (findKey(k) != NONE) throw fail(a() + " should not have key " + Compare.show(k)); return this; }
  public ObjectAssert<T> containsValue(Object v) { for (Object x : map().values()) if (Compare.same(v, x)) return this; throw fail(a() + " has no value " + Compare.show(v)); }
  public ObjectAssert<T> containsEntry(Object k, Object v) {
    Object key = findKey(k);
    if (key == NONE || !Compare.same(v, map().get(key))) throw fail(a() + " does not contain " + Compare.show(k) + "=" + Compare.show(v));
    return this;
  }
  public ObjectAssert<T> containsAllEntriesOf(Map<?, ?> other) { for (Map.Entry<?, ?> e : other.entrySet()) containsEntry(e.getKey(), e.getValue()); return this; }
  public ObjectAssert<T> containsExactlyInAnyOrderEntriesOf(Map<?, ?> other) { if (!Compare.same(other, map())) throw fail("expected " + other + " but was " + a()); return this; }
  public ObjectAssert<T> containsExactlyEntriesOf(Map<?, ?> other) { return containsExactlyInAnyOrderEntriesOf(other); }
  public ObjectAssert<T> containsOnlyKeys(Object... ks) { if (!Compare.same(new HashSet<>(Arrays.asList(ks)), new HashSet<>(map().keySet()))) throw fail(a() + " keys are not " + Arrays.toString(ks)); return this; }

  // ---- optionals ----
  private Optional<?> opt() { if (!(actual instanceof Optional)) throw fail("expected an Optional but was " + a()); return (Optional<?>) actual; }
  public ObjectAssert<T> isPresent() { if (!opt().isPresent()) throw fail("expected a value but Optional was empty"); return this; }
  public ObjectAssert<T> isNotPresent() { if (opt().isPresent()) throw fail("expected an empty Optional but was " + a()); return this; }
  public ObjectAssert<T> hasValue(Object v) { if (!opt().isPresent() || !Compare.same(v, opt().get())) throw fail("expected Optional[" + Compare.show(v) + "] but was " + a()); return this; }
  public ObjectAssert<Object> get() { return new ObjectAssert<>(opt().orElseThrow(() -> fail("Optional was empty"))); }
}
