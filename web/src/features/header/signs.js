// What the storey under each section of the bar says: a figure, what it counts, and a caveat where
// the site has one. Only what the page already knows; whatever is not confirmed says so.
export function signs({ t, tenants, directory, gallery, railway, hours, venue }) {
  return {
    shops: tenants.length
      ? { figure: String(tenants.length), text: t['nav.sign.shops'], note: directory.confirmedOnly ? '' : t['nav.sign.shopsUnverified'] }
      : { text: t['shops.pending'] },
    rail: railway.hotline
      ? { figure: railway.hotline, text: t['rail.hotline'], note: t['nav.rail.desc'] }
      : { text: t['nav.rail.desc'] },
    gallery: { figure: String(gallery.length), text: t['nav.sign.photos'], note: t['gallery.note'] },
    contact: hours?.open
      ? { figure: `${hours.open}\u2013${hours.close}`, text: t['nav.sign.hours'], note: hours.verified ? venue.street : t['nav.sign.hoursUnverified'] }
      : { text: hours?.text || t['nav.contact.desc'], note: hours && !hours.verified ? t['nav.sign.hoursUnverified'] : venue.street },
  };
}
