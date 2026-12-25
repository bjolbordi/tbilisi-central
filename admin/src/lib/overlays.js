// Which layers are open above the page (dialogs, side drawers, menus), in the order they opened.
// Escape closes only the one on top, and the page's own shortcuts stand back while a dialog is open.
// Components enter and leave from an effect; nothing here draws anything.

const stack = [];

export function enterOverlay(kind) {
  const token = { kind };
  stack.push(token);
  return token;
}

export function leaveOverlay(token) {
  const at = stack.indexOf(token);
  if (at >= 0) stack.splice(at, 1);
}

export const isTopOverlay = (token) => stack[stack.length - 1] === token;

export const anyDialogOpen = () => stack.some((x) => x.kind === 'dialog');
