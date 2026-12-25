export const rint = (rng, n) => Math.floor(rng() * n);
export const shuffle = (rng, a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = rint(rng, i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export class RuleError extends Error { }
export const must = (ok, msg) => { if (!ok) throw new RuleError(msg); };
