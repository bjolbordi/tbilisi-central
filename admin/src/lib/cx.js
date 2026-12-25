// Join class names, leaving out whatever is empty or false.
export const cx = (...names) => names.filter(Boolean).join(' ');
