// Sessions in the browser (web build): the browser's own localStorage.
export const authStorage = typeof window !== 'undefined' ? window.localStorage : undefined;
