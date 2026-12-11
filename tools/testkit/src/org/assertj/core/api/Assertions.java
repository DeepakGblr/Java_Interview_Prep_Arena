package org.assertj.core.api;

import org.assertj.core.data.Offset;

/** Arena test kit: the commonly used subset of AssertJ's entry points. */
public class Assertions {
  protected Assertions() {}

  public static <T> ObjectAssert<T> assertThat(T actual) { return new ObjectAssert<>(actual); }
  /** Iterables keep their element type so lambdas in allMatch/noneMatch/... see typed elements. */
  public static <E> IterableAssert<E> assertThat(Iterable<? extends E> actual) { return new IterableAssert<>(actual); }

  public static ThrowableAssert assertThatThrownBy(ThrowableAssert.ThrowingCallable call) {
    return new ThrowableAssert(ThrowableAssert.capture(call)).isNotNullThrowable();
  }
  public static ThrowableAssert assertThatCode(ThrowableAssert.ThrowingCallable call) {
    return new ThrowableAssert(ThrowableAssert.capture(call));
  }
  public static <T extends Throwable> ThrowableTypeAssert<T> assertThatExceptionOfType(Class<? extends T> type) { return new ThrowableTypeAssert<>(type); }
  public static ThrowableTypeAssert<IllegalArgumentException> assertThatIllegalArgumentException() { return new ThrowableTypeAssert<>(IllegalArgumentException.class); }
  public static ThrowableTypeAssert<IllegalStateException> assertThatIllegalStateException() { return new ThrowableTypeAssert<>(IllegalStateException.class); }
  public static ThrowableTypeAssert<NullPointerException> assertThatNullPointerException() { return new ThrowableTypeAssert<>(NullPointerException.class); }
  public static ThrowableTypeAssert<UnsupportedOperationException> assertThatUnsupportedOperationException() { return new ThrowableTypeAssert<>(UnsupportedOperationException.class); }

  public static <T extends Number> Offset<T> offset(T value) { return Offset.offset(value); }
  public static <T extends Number> Offset<T> within(T value) { return Offset.offset(value); }
  public static Offset<Double> withPrecision(Double value) { return Offset.offset(value); }
  public static Offset<Float> withPrecision(Float value) { return Offset.offset(value); }

  public static <T> T fail(String message) { throw new AssertionError(message); }
}
