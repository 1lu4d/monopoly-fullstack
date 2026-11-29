// "One task at a time per key" (in-process). Used per room so that concurrent actions
// never work on the same stale copy of the saved data (load-modify-save races).
// Right for ONE server instance; several instances would need a shared (Redis) lock.
export function createKeyedLock() {
  const tails = new Map();
  return {
    run(key, task) {
      const previous = tails.get(key) ?? Promise.resolve();
      const run = previous.then(task);
      const tail = run.catch(() => {}); // a failing task must not block the next one
      tails.set(key, tail);
      tail.then(() => { if (tails.get(key) === tail) tails.delete(key); });
      return run;
    },
  };
}
