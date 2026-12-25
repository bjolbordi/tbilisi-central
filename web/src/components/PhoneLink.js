import { createElement as h } from 'react';
import { IconLink } from './IconLink.js';
import { useSite } from '../lib/site.js';

// The centre's phone number, where one is on record. With `label` the number follows the label.
export function PhoneLink({ label }) {
  const { venue } = useSite();
  if (!venue.phone) return null;
  return h(IconLink, { href: `tel:${venue.phone.number}`, icon: 'phone' }, label ? `${label} · ${venue.phone.display}` : venue.phone.display);
}
