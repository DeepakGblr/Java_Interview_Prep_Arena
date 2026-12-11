package org.assertj.core.api;

/** Arena test kit: assertions on a thrown exception. */
public class ThrowableAssert {
  @FunctionalInterface
  public interface ThrowingCallable {
    void call() throws Throwable;
  }

  private final Throwable thrown;

  public ThrowableAssert(Throwable thrown) { this.thrown = thrown; }

  static Throwable capture(ThrowingCallable call) {
    try {
      call.call();
      return null;
    } catch (Throwable t) {
      return t;
    }
  }

  ThrowableAssert isNotNullThrowable() {
    if (thrown == null) throw new AssertionError("expected an exception to be thrown, but nothing was thrown");
    return this;
  }

  private String what() { return thrown == null ? "nothing" : thrown.getClass().getSimpleName() + "(\"" + thrown.getMessage() + "\")"; }

  public ThrowableAssert isInstanceOf(Class<?> type) {
    if (!type.isInstance(thrown)) throw new AssertionError("expected " + type.getSimpleName() + " to be thrown but was " + what());
    return this;
  }
  public ThrowableAssert isNotInstanceOf(Class<?> type) {
    if (type.isInstance(thrown)) throw new AssertionError("expected not to be a " + type.getSimpleName() + " but was " + what());
    return this;
  }
  public ThrowableAssert isExactlyInstanceOf(Class<?> type) {
    if (thrown == null || thrown.getClass() != type) throw new AssertionError("expected exactly " + type.getSimpleName() + " but was " + what());
    return this;
  }
  public ThrowableAssert hasMessage(String message, Object... args) {
    String want = args.length == 0 ? message : String.format(message, args);
    if (thrown == null || !java.util.Objects.equals(want, thrown.getMessage())) throw new AssertionError("expected message \"" + want + "\" but was " + what());
    return this;
  }
  public ThrowableAssert hasMessageContaining(String part) {
    if (thrown == null || thrown.getMessage() == null || !thrown.getMessage().contains(part)) throw new AssertionError("expected a message containing \"" + part + "\" but was " + what());
    return this;
  }
  public ThrowableAssert hasMessageStartingWith(String p) {
    if (thrown == null || thrown.getMessage() == null || !thrown.getMessage().startsWith(p)) throw new AssertionError("expected a message starting with \"" + p + "\" but was " + what());
    return this;
  }
  public ThrowableAssert hasNoCause() {
    if (thrown != null && thrown.getCause() != null) throw new AssertionError("expected no cause");
    return this;
  }
  public ThrowableAssert hasCauseInstanceOf(Class<?> type) {
    if (thrown == null || !type.isInstance(thrown.getCause())) throw new AssertionError("expected cause " + type.getSimpleName());
    return this;
  }
  public void doesNotThrowAnyException() {
    if (thrown != null) throw new AssertionError("expected no exception but got " + what());
  }
  public ThrowableAssert as(String text, Object... args) { return this; }
  public ThrowableAssert describedAs(String text, Object... args) { return this; }

  // assertThatExceptionOfType(...).isThrownBy(...) style
  public ThrowableAssert withMessage(String message, Object... args) { return hasMessage(message, args); }
  public ThrowableAssert withMessageContaining(String part) { return hasMessageContaining(part); }
  public ThrowableAssert withMessageStartingWith(String p) { return hasMessageStartingWith(p); }
  public ThrowableAssert withNoCause() { return hasNoCause(); }
  public ThrowableAssert withCauseInstanceOf(Class<?> type) { return hasCauseInstanceOf(type); }
}
