// A tiny shared counter of "things in progress": API calls and page changes.
// <TopProgress /> listens to it and shows the orange bar while anything is busy.
let count = 0;
const listeners = new Set();
const emit = () => listeners.forEach((fn) => fn());

export function startBusy() {
  count += 1;
  emit();
  let done = false;
  return () => {
    if (done) return;
    done = true;
    count -= 1;
    emit();
  };
}

export const subscribeBusy = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
export const isBusy = () => count > 0;
