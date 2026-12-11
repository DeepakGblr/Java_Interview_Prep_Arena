package org.junit;

import java.lang.annotation.*;

/** Arena test kit: minimal stand-in for JUnit 4's @Test (supports {@code expected}). */
@Retention(RetentionPolicy.RUNTIME)
@Target(ElementType.METHOD)
public @interface Test {
  Class<? extends Throwable> expected() default None.class;

  final class None extends Throwable {
    private None() {}
  }
}
