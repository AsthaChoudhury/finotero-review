type Listener = (name: string) => void;
let listener: Listener | null = null;

export function openNewCustomer(name = '') {
  listener?.(name);
}

export function setNewCustomerOpener(fn: Listener | null) {
  listener = fn;
}
