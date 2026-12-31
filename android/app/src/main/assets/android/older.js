// For tablets whose built-in browser is a few years old.
for (const C of [Array, String]) if (!C.prototype.at) Object.defineProperty(C.prototype, 'at', { value(i) { return this[i < 0 ? this.length + i : i]; } });
if (!Array.prototype.findLastIndex) Object.defineProperty(Array.prototype, 'findLastIndex', { value(f) { for (let i = this.length - 1; i >= 0; i--) if (f(this[i], i, this)) return i; return -1; } });
if (!Element.prototype.replaceChildren) Element.prototype.replaceChildren = function (...kids) { while (this.lastChild) this.lastChild.remove(); this.append(...kids); };
