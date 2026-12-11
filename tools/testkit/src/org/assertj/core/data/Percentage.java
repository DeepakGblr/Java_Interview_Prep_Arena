package org.assertj.core.data;

/** Arena test kit: percentage tolerance for isCloseTo. */
public final class Percentage {
  public final double value;

  private Percentage(double value) { this.value = value; }

  public static Percentage withPercentage(double value) { return new Percentage(value); }
}
