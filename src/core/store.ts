// Minimal observable value. Screens subscribe and must unsubscribe on cleanup.

export type Listener<T> = (value: T, prev: T) => void;

export class Store<T> {
  private listeners = new Set<Listener<T>>();
  constructor(private value: T) {}

  get(): T {
    return this.value;
  }

  set(next: T) {
    const prev = this.value;
    this.value = next;
    for (const fn of this.listeners) fn(next, prev);
  }

  update(fn: (value: T) => T) {
    this.set(fn(this.value));
  }

  subscribe(fn: Listener<T>): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
}
