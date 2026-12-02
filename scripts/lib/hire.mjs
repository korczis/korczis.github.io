// The hire lead sentence for the generators (rule project.bot-discoverability): role, stack and
// availability in one plain sentence, from data/cv.toml [hire] and i18n hire_lead, the same words
// templates/partials/hire-lead.html renders as the first paragraph of /hire/. build-llms.mjs opens
// llms.txt with it, build-resume.mjs makes it basics.summary, and check-discoverability.mjs proves
// that every copy equals the built page (a non-breaking space of the typography is a space).
import { identity, local, readToml, t } from './derive.mjs';

// The sentence in a language, or null while data/cv.toml [hire] available is not true.
export function hireLead(lang, cv = readToml('data/cv.toml')) {
  const h = cv.hire;
  if (h?.available !== true) return null;
  const words = h.engagement.map((e) => t(`hire_engagement_${e.replace(/-/g, '_')}`, lang));
  const engagement = words.length > 1 ? `${words.slice(0, -1).join(', ')} ${t('word_or', lang)} ${words.at(-1)}` : words[0];
  let start = '';
  if (h.start === 'immediately') start = t('hire_lead_now', lang);
  else if (h.start) start = t('hire_lead_from', lang, { date: h.start });
  return t('hire_lead', lang, {
    name: identity().author,
    headline: local(h, 'headline', lang) ?? h.headline,
    start,
    engagement,
    workplace: t(`hire_workplace_${h.workplace.replace(/-/g, '_')}`, lang),
    regions: local(h, 'regions', lang) ?? h.regions,
  });
}
