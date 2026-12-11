package org.assertj.core.data;

/** Arena test kit: tolerance for isCloseTo (stand-in for AssertJ's Offset). */
public final class Offset<T extends Number> {
  public final T value;

  private Offset(T value) { this.value = value; }

  public static <T extends Number> Offset<T> offset(T value) { return new Offset<>(value); }
}
