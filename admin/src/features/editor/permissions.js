// What the signed-in person may change on the open record. The server decides for real; these
// mirror its rules so the form can switch off what would be refused anyway.
//
//   env: { canEdit, fullWrite, user, defaultLocale }
//   roles: the roles a field (or the group or list around it) is limited to, if any

// May this field be edited? For a text kept per language, `locale` says which one.
export function mayEdit(env, field, locale, roles) {
  if (!env.canEdit || field.readOnly) return false;
  if (roles && !roles.includes(env.user.role)) return false;
  if (env.fullWrite) return true;
  // A translator writes only the translated texts, and only in their own languages.
  if (env.user.role === 'translator') {
    return !!field.localized && !!locale && locale !== env.defaultLocale && (env.user.locales || []).includes(locale);
  }
  return false;
}

// May list items be added, removed and moved, and one-press group actions used?
export const mayRestructure = (env, roles) => env.canEdit && env.fullWrite && (!roles || roles.includes(env.user.role));
