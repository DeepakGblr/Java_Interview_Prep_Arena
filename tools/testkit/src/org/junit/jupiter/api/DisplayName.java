package org.junit.jupiter.api;

import java.lang.annotation.*;

/** Arena test kit: minimal stand-in for JUnit 5 (runs in the browser without the real library). */
@Retention(RetentionPolicy.RUNTIME)
@Target({ElementType.METHOD,ElementType.TYPE})
public @interface DisplayName {
  String value() default "";
}
