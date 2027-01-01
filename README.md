# Community

A private place for a creator and their paying members, on your own database, for [Adminium](https://adminium.dev): spaces to talk in, events, a library of files, levels with a monthly price, and the tools to keep order fairly. Adults only; no messages between members.

Two sides are built from this repository: the members' (`customer`) and the team's (`staff`). Everything they may read and do is decided by Adminium from `manifest.json`, never by a page.

## Look at it without Adminium

```sh
npm ci
npm run dev
```

The page opens on a made-up community, Pencil Harbour, held in the browser.

| Address | What you see |
|---|---|
| `/` | the community as a visitor |
| `/?as=jonas` | home, as a paying member |
| `/today?side=team&as=mara` | the team's side as the owner (`ben`: a member of the team) |
| `/?parts&as=jonas` | every shared part on one page |

`&now=2027-01-14T18:05` moves its clock, `&offline` shows what a page says when Adminium does not answer.

## Where things are

| | |
|---|---|
| `src/manifest/` | the tables, rules, roles, public doors and e-mails; `npm run manifest` writes `manifest.json`, `npm run manifest:check` asks Adminium's validator |
| `src/manifest/waits.ts` | what the app leaves switched off until Adminium can do it |
| `src/app/`, `src/surface-nav.ts` | the frames, the menus and the addresses |
| `src/screens/` | one file a screen |
| `src/components/`, `src/styles/look.css` | what screens are made of |
| `src/data/core/` | who is signed in, what they may enter, and the port every page reads through |
| `src/data/sample/` | Pencil Harbour; `npm run sample` writes the bundle an owner can add |
| `translations/` | the words, in parts, in eight languages |

## For whoever runs a community

[`docs/`](docs/README.md) is their handbook: the first day, levels and money, order, events and e-mails, and what stays their own duty.

**Points to check.** Adminium lists, in Admin beside the legal texts, 31 matters where the law or the tax office may ask something of a community: what the app does, why it can matter, and what we chose. The owner reads the same list under Settings › Law. They are product research, not legal advice, and no lawyer or tax adviser has read them.

## Updating to the next version

- It needs Adminium **0.4.34** or later. Update Adminium first.
- Nothing is asked of you, and no row is changed.
- **Did you publish our draft of the privacy text?** Look at its part about deleting an account. The old draft said that the words of somebody's posts always go with the account. In truth they choose, and may leave the words under "Former member". Our draft says so now; your published text stays as it is until you change it.
- **Do you sell a level with a minimum term?** Whoever cancelled it during that term was told, by e-mail and on the page, that it ends with the paid period and that nothing more is charged. In truth it runs to the end of the term, and its payments with it. The e-mail and the page now say that the term may hold them, and name its last day where the payment service tells it. If somebody cancelled such a level before the update, write to them.
- **Did somebody change the currency in the settings while memberships ran?** The notice now offers the currency those memberships were sold in, so you can choose it again.

## Tests

```sh
npm test                 # units, and every address drawn on the sample
npm run visual           # the pages in a real browser: pictures and axe (after npm run build)
npm run contract         # the app on a built Adminium
```

The contract tests want `ADMINIUM_REPO`, a built checkout of the release in `.github/workflows/contract.yml`; `TEST_POSTGRES_URL` and `TEST_MYSQL_URL` add the other two databases, `CONTRACT_ENGINES=sqlite` keeps to one. They sign in as the people themselves: `src/testing/matrix.ts` says who may see what, and a new door behind the gate is one line there.

## Licence

MIT
