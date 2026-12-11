// Western (tropical) zodiac with the most common date boundaries.
// `from` is the first day of the sign (MM-DD). Element drives the chip colour in the UI.
export const SIGNS = [
  { id: 'capricorn', glyph: '♑', name: 'Capricorn', element: 'earth', from: '12-22', to: '01-19', vibe: 'steady · ambitious · loyal' },
  { id: 'aquarius', glyph: '♒', name: 'Aquarius', element: 'air', from: '01-20', to: '02-18', vibe: 'quirky · kind · original' },
  { id: 'pisces', glyph: '♓', name: 'Pisces', element: 'water', from: '02-19', to: '03-20', vibe: 'dreamy · gentle · artsy' },
  { id: 'aries', glyph: '♈', name: 'Aries', element: 'fire', from: '03-21', to: '04-19', vibe: 'brave · bubbly · bold' },
  { id: 'taurus', glyph: '♉', name: 'Taurus', element: 'earth', from: '04-20', to: '05-20', vibe: 'cozy · patient · sweet' },
  { id: 'gemini', glyph: '♊', name: 'Gemini', element: 'air', from: '05-21', to: '06-20', vibe: 'chatty · curious · fun' },
  { id: 'cancer', glyph: '♋', name: 'Cancer', element: 'water', from: '06-21', to: '07-22', vibe: 'caring · cuddly · loyal' },
  { id: 'leo', glyph: '♌', name: 'Leo', element: 'fire', from: '07-23', to: '08-22', vibe: 'sunny · proud · generous' },
  { id: 'virgo', glyph: '♍', name: 'Virgo', element: 'earth', from: '08-23', to: '09-22', vibe: 'tidy · thoughtful · helpful' },
  { id: 'libra', glyph: '♎', name: 'Libra', element: 'air', from: '09-23', to: '10-22', vibe: 'charming · fair · artsy' },
  { id: 'scorpio', glyph: '♏', name: 'Scorpio', element: 'water', from: '10-23', to: '11-21', vibe: 'deep · loyal · mysterious' },
  { id: 'sagittarius', glyph: '♐', name: 'Sagittarius', element: 'fire', from: '11-22', to: '12-21', vibe: 'adventurous · funny · free' },
];

const toNum = (mmddStr) => {
  const [m, d] = mmddStr.split('-').map(Number);
  return m * 100 + d;
};

// Sign for a month/day. Feb 29 is Pisces.
export function zodiacFor(month, day) {
  const md = month * 100 + day;
  if (md >= 1222 || md < 120) return SIGNS[0]; // Capricorn wraps around New Year
  let sign = SIGNS[1];
  for (const s of SIGNS.slice(1)) if (md >= toNum(s.from)) sign = s;
  return sign;
}

// Text presentation (U+FE0E) so the glyph takes the CSS colour instead of a purple emoji tile.
export const glyphText = (sign) => sign.glyph + '︎';
