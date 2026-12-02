# Credits

## Siddur text
The Hebrew prayer texts in the Siddur tab (data/siddur/*.json) come from **OnlineSiddur.com** (built by Ethan
Piliavin), used with the site owner's permission. Its Hebrew texts are derived from **Sefaria.org**, an open library of
Jewish texts; Sefaria's texts carry open licences that differ per text (the licences are listed on
https://onlinesiddur.com/about/: Creative Commons CC0, CC-BY, CC-BY-NC and CC-BY-SA, and public domain).

- GN Events is free and non-commercial. If it is ever sold or shows ads, re-check the NC (non-commercial) texts.
- Refresh with `node scripts/import-onlinesiddur.mjs` (downloads the site's own Markdown files, one at a time).
- Hallel was kept from the earlier Sefaria import (Ari reads like Sefard).
- The Hebrew typeface is Noto Serif Hebrew (SIL Open Font Licence).

## Mishnah of the day
The day's Mishnah Yomit comes from the Sefaria calendar (https://www.sefaria.org/api/calendars). The Hebrew text is
Torat Emet 357 (vowelled, CC-BY-NC) and the English preview in the banner is Dr. Joshua Kulp's *Mishnah Yomit* (CC-BY),
both via Sefaria. Non-commercial use only for the Hebrew text, like the siddur text above.
