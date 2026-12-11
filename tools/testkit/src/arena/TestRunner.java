package arena;

import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.lang.reflect.Modifier;
import java.util.ArrayList;
import java.util.List;

/**
 * Runs the named test methods of a JUnit-style test class, in order, and prints one machine-readable line per
 * test in the arena's harness format ({@code @@CASE i PASS|FAIL|ERROR detail}), then {@code @@DONE}.
 * A fresh instance is created per test; @BeforeEach/@Before and @AfterEach/@After methods run around it.
 * @Disabled/@Ignore are ignored on purpose: in the arena every test counts.
 */
public final class TestRunner {
  private TestRunner() {}

  public static void run(Class<?> testClass, String... methodNames) {
    List<Method> before = new ArrayList<>(), after = new ArrayList<>();
    for (Method m : testClass.getDeclaredMethods()) {
      if (has(m, "BeforeEach") || has(m, "Before")) before.add(m);
      if (has(m, "AfterEach") || has(m, "After")) after.add(m);
    }
    for (Method m : testClass.getDeclaredMethods()) {
      if ((has(m, "BeforeAll") || has(m, "BeforeClass")) && Modifier.isStatic(m.getModifiers())) {
        try { m.setAccessible(true); m.invoke(null); } catch (Throwable t) { /* reported per test below */ }
      }
    }
    for (int i = 0; i < methodNames.length; i++) {
      String result;
      try {
        Method test = find(testClass, methodNames[i]);
        Class<? extends Throwable> expected = expectedException(test);
        Object instance = newInstance(testClass);
        for (Method b : before) { b.setAccessible(true); b.invoke(instance); }
        Throwable failure = null;
        try {
          test.setAccessible(true);
          test.invoke(instance);
        } catch (InvocationTargetException e) {
          failure = e.getCause();
        } finally {
          for (Method a : after) { try { a.setAccessible(true); a.invoke(instance); } catch (Throwable ignored) { /* keep the test's own result */ } }
        }
        if (expected != null) {
          if (failure == null) result = "FAIL expected " + expected.getSimpleName() + " to be thrown";
          else if (expected.isInstance(failure)) result = "PASS";
          else result = "FAIL expected " + expected.getSimpleName() + " but got " + describe(failure);
        } else if (failure == null) result = "PASS";
        else if (failure instanceof AssertionError) result = "FAIL " + oneLine(failure.getMessage());
        else result = "ERROR " + describe(failure);
      } catch (InvocationTargetException e) {
        result = "ERROR in setup: " + describe(e.getCause());
      } catch (Throwable t) {
        result = "ERROR " + describe(t);
      }
      System.out.println("@@CASE " + i + " " + result);
    }
    System.out.println("@@DONE");
  }

  private static boolean has(Method m, String simpleName) {
    for (java.lang.annotation.Annotation a : m.getAnnotations()) if (a.annotationType().getSimpleName().equals(simpleName)) return true;
    return false;
  }

  private static Class<? extends Throwable> expectedException(Method m) {
    org.junit.Test t = m.getAnnotation(org.junit.Test.class);
    if (t == null || t.expected() == org.junit.Test.None.class) return null;
    return t.expected();
  }

  private static Method find(Class<?> c, String name) throws NoSuchMethodException {
    for (Class<?> k = c; k != null; k = k.getSuperclass()) {
      for (Method m : k.getDeclaredMethods()) if (m.getName().equals(name) && m.getParameterCount() == 0) return m;
    }
    throw new NoSuchMethodException(name);
  }

  private static Object newInstance(Class<?> c) throws Exception {
    java.lang.reflect.Constructor<?> k = c.getDeclaredConstructor();
    k.setAccessible(true);
    return k.newInstance();
  }

  private static String describe(Throwable t) {
    if (t == null) return "unknown error";
    String msg = t.getMessage();
    return t.getClass().getSimpleName() + (msg == null ? "" : ": " + oneLine(msg));
  }

  private static String oneLine(String s) {
    if (s == null) return "assertion failed";
    s = s.replace('\n', ' ').replace('\r', ' ');
    return s.length() > 400 ? s.substring(0, 400) + "…" : s;
  }
}
