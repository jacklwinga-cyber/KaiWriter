# KaiBrand Kit

One file format for sharing a company's brand between KaiHub apps: company
name and contact details, brand colours, fonts and the logo. Pure
TypeScript, no dependencies, no network.

- **KaiWriter** writes it: Brand Studio ▸ a brand profile ▸ *Use in KaiHub
  apps* saves `Name.kaibrand.json`.
- **KaiInvoice** reads it: Settings ▸ Business Profile & Logo ▸ *Import
  KaiBrand Kit…* (it keeps a copy of this reader in `lib/kaibrand-kit.ts`).

The file is made on the person's device and goes only where they send it.
There is no shared server.

```ts
import { parseBrandKit, splitAddress, primaryColour } from '@kainoter/kaibrand-kit';

const { kit, warnings } = parseBrandKit(fileText); // throws on files that are not kits
kit.company.name; kit.logo?.dataUrl; primaryColour(kit);
splitAddress(kit.company.address); // { street, city, postcode }
```

## Keeping copies in step

KaiInvoice (`lib/kaibrand-kit.ts`) and KaiNotes (`app/src/lib/kaibrand-kit.ts`) keep a copy of
this reader. Reader fingerprint (SHA-256 of `src/index.ts`): `79828910eef1ac609037f658002f227cc4dc1dbc828ed4c25d3dfd35303b2cd7`.
A test fails when the reader changes until this fingerprint is updated; update the copies in
the same change. See `docs/KAIHUB_INTEGRATION.md` for the versioning rules.

## Rules for readers

Always pass a file through `parseBrandKit` before using it: the file comes
from outside the app. The reader:

- keeps only known fields;
- removes markup and control characters from text;
- checks e-mail and website addresses;
- accepts only `#RRGGBB` colours;
- accepts logos only as PNG, JPEG or WebP data URLs up to 800 KB (SVG is
  refused because it can carry scripts);
- refuses files from a newer version.

## Version 1 fields

`format` (`"kaihub-brand-kit"`), `version`, `name`, `createdAt`,
`createdBy`, `company` (name, tradingName, tagline, address, phone, email,
website, vatNumber, companyNumber), `colours` (name, hex, role), `fonts`
(heading, body: family and weight), `logo` and `logoOnDark` (dataUrl, width,
height).
