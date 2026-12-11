package org.junit;

import java.lang.annotation.*;

/** Arena test kit: minimal stand-in for JUnit 4. */
@Retention(RetentionPolicy.RUNTIME)
@Target({ElementType.METHOD, ElementType.TYPE})
public @interface Ignore {
  String value() default "";
}
