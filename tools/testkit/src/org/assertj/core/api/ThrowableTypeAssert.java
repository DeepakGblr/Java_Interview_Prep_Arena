package org.assertj.core.api;

/** Arena test kit: assertThatExceptionOfType(X.class).isThrownBy(...). */
public class ThrowableTypeAssert<T extends Throwable> {
  private final Class<? extends T> type;

  public ThrowableTypeAssert(Class<? extends T> type) { this.type = type; }

  public ThrowableAssert isThrownBy(ThrowableAssert.ThrowingCallable call) {
    return new ThrowableAssert(ThrowableAssert.capture(call)).isNotNullThrowable().isInstanceOf(type);
  }

  public ThrowableTypeAssert<T> describedAs(String text, Object... args) { return this; }
}
