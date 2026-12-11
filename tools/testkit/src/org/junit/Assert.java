package org.junit;

import arena.Compare;

/** Arena test kit: the commonly used subset of JUnit 4's Assert. */
public final class Assert {
  private Assert() {}

  public static void fail(String message) { throw new AssertionError(message); }
  public static void fail() { throw new AssertionError("failed"); }

  public static void assertEquals(Object expected, Object actual) { assertEquals(null, expected, actual); }
  public static void assertEquals(String message, Object expected, Object actual) {
    if (!Compare.same(expected, actual)) throw new AssertionError(prefix(message) + "expected:<" + Compare.show(expected) + "> but was:<" + Compare.show(actual) + ">");
  }
  public static void assertEquals(long expected, long actual) { assertEquals(null, (Object) expected, (Object) actual); }
  public static void assertEquals(String message, long expected, long actual) { assertEquals(message, (Object) expected, (Object) actual); }
  public static void assertEquals(double expected, double actual, double delta) { assertEquals(null, expected, actual, delta); }
  public static void assertEquals(String message, double expected, double actual, double delta) {
    if (Math.abs(expected - actual) > delta && Double.compare(expected, actual) != 0) throw new AssertionError(prefix(message) + "expected:<" + expected + "> but was:<" + actual + ">");
  }
  public static void assertNotEquals(Object unexpected, Object actual) {
    if (Compare.same(unexpected, actual)) throw new AssertionError("values should differ, both were:<" + Compare.show(actual) + ">");
  }
  public static void assertArrayEquals(Object expected, Object actual) { assertEquals(null, expected, actual); }
  public static void assertTrue(boolean condition) { assertTrue(null, condition); }
  public static void assertTrue(String message, boolean condition) { if (!condition) throw new AssertionError(prefix(message) + "expected true"); }
  public static void assertFalse(boolean condition) { assertFalse(null, condition); }
  public static void assertFalse(String message, boolean condition) { if (condition) throw new AssertionError(prefix(message) + "expected false"); }
  public static void assertNull(Object o) { if (o != null) throw new AssertionError("expected null but was:<" + Compare.show(o) + ">"); }
  public static void assertNotNull(Object o) { if (o == null) throw new AssertionError("expected a value but was null"); }
  public static void assertSame(Object expected, Object actual) { if (expected != actual) throw new AssertionError("expected the same instance"); }

  private static String prefix(String message) { return message == null || message.isEmpty() ? "" : message + " ==> "; }
}
