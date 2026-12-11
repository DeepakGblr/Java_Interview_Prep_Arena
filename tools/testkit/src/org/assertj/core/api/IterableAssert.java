package org.assertj.core.api;

import arena.Compare;
import java.util.function.Consumer;
import java.util.function.Predicate;

/** Arena test kit: assertions on an Iterable that keep the element type for lambda-based checks. */
public class IterableAssert<E> extends ObjectAssert<Iterable<? extends E>> {
  public IterableAssert(Iterable<? extends E> actual) { super(actual); }

  @SuppressWarnings("unchecked")
  private Iterable<E> each() { return (Iterable<E>) actual; }

  public IterableAssert<E> allMatch(Predicate<? super E> p) { for (E x : each()) if (!p.test(x)) throw fail(Compare.show(x) + " does not match"); return this; }
  public IterableAssert<E> noneMatch(Predicate<? super E> p) { for (E x : each()) if (p.test(x)) throw fail(Compare.show(x) + " should not match"); return this; }
  public IterableAssert<E> anyMatch(Predicate<? super E> p) { for (E x : each()) if (p.test(x)) return this; throw fail("no element matches"); }
  public IterableAssert<E> allSatisfy(Consumer<? super E> c) { for (E x : each()) c.accept(x); return this; }
  public IterableAssert<E> anySatisfy(Consumer<? super E> c) {
    for (E x : each()) { try { c.accept(x); return this; } catch (AssertionError ignored) { /* try the next */ } }
    throw fail("no element satisfies the requirements");
  }
}
