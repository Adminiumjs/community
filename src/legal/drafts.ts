/**
 * DRAFTS OF THE LEGAL TEXTS A COMMUNITY HAS TO WRITE, for Germany, the United Kingdom and the United States.
 *
 * NOT LEGAL ADVICE, AND READ BY NO LAWYER. Each is a place to start: the owner copies one into Adminium's legal texts, changes
 * it to what the community really does, and answers for it. What may be different for a community is written down in
 * `points.json`, which Settings › Law shows beside them. The app never publishes a draft, and no member sees one.
 *
 * Every text says what this app does and nothing it doesn't. `{hole}` is filled from the community's own settings (`filled`);
 * a bracket `[…]` is for the owner. German says "du", like the pages, but for the withdrawal information: its words are the
 * law's own model (Anlage 1 zu Artikel 246a § 1 Absatz 2 Satz 2 EGBGB, as it stands since 19 June 2026), taken word for word.
 * A changed word loses what the model protects, so what the community adds stands under a heading after it.
 */
import type { Row } from "../data/core/rows.ts";

export type DraftKind = "legal_notice" | "terms" | "withdrawal_info" | "privacy" | "accessibility";
export type DraftProfile = "de" | "uk" | "us";
export interface Draft {
  profile: DraftProfile;
  kind: DraftKind;
  /** The one language it is written in. A legal text is not translated by a machine. */
  language: "de-DE" | "en-GB" | "en-US";
  body: string;
}

const NOTICE_DE = `
## Anbieter
{legal}
{address}

## Kontakt
E-Mail: {email}
Telefon: {phone}

## Vertreten durch
[Bei einer Gesellschaft: Rechtsform und Name der Geschäftsführung]

## Register und Steuer
[Registergericht und Registernummer, falls vorhanden]
[Umsatzsteuer-Identifikationsnummer oder Wirtschafts-Identifikationsnummer, falls vorhanden. Nie die Steuernummer]

## Verantwortlich für den Inhalt
[Nur bei journalistisch-redaktionellen Inhalten: Name und Anschrift]

## Kontaktstelle für Mitglieder und Behörden
Mitglieder, Behörden und Gerichte erreichen uns unter {contact}. Dort liest ein Mensch. Du kannst uns auf Deutsch [und in welchen Sprachen noch] schreiben.

Stimmt etwas in der Community nicht, melde es über „Etwas melden“ unten auf jeder Seite. Ein Konto brauchst du dafür nicht.

## Streitbeilegung
[Pflicht, wenn du am 31. Dezember des letzten Jahres mehr als zehn Personen beschäftigt hast. Zum Beispiel: „Wir sind nicht bereit und nicht verpflichtet, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen.“]
`;

const TERMS_DE = `
## 1. Mit wem du den Vertrag schließt
Dein Vertragspartner ist {legal}, {address}.

## 2. Was du bekommst
Eine Mitgliedschaft öffnet dir Räume, Termine und Inhalte der Community {community}. Was zu welcher Stufe gehört, steht im Angebot und in der E-Mail, die du beim Abschluss bekommst. Mitglied werden kannst du ab 18 Jahren.

## 3. Preis und Zahlung
Alle Preise stehen auf der Seite „Stufen und Preise“ [und enthalten die Umsatzsteuer]. Du bezahlst im Voraus für jeden Zeitraum auf der Seite von [Zahlungsdienst].

## 4. Beginn
Verlangst du beim Abschluss ausdrücklich einen früheren Beginn, beginnt die Mitgliedschaft sofort. Sonst beginnt sie nach 14 Tagen.

## 5. Laufzeit und Kündigung
Die Mitgliedschaft läuft, bis du kündigst. Du kannst jederzeit zum Ende des bezahlten Zeitraums kündigen, bei einer Mindestlaufzeit frühestens zu deren Ende.

Kündigen kannst du in deinem Konto, über „Vertrag kündigen“ unten auf jeder Seite, per E-Mail oder per Brief. Eine Anmeldung ist dafür nicht nötig. Das Recht, aus wichtigem Grund zu kündigen, bleibt unberührt.

[Nur bei einer Jahresstufe: „Nach dem ersten Jahr läuft die Mitgliedschaft weiter. Wir berechnen dann jeweils ein Jahr. Du kannst jederzeit mit einer Frist von einem Monat gehen und bekommst die nicht genutzten Tage zurück.“]

## 6. Preisänderungen
Ein neuer Preis gilt für dich erst, wenn du ihm zugestimmt hast. Antwortest du nicht, bleibt dein Preis, wie er ist.

## 7. Wenn sich etwas ändert
Fällt ein Raum weg oder ändert sich deine Stufe zu deinem Nachteil, schreiben wir dir mindestens 30 Tage vorher. Danach kannst du 30 Tage lang ohne Kosten gehen und bekommst die nicht genutzten Tage zurück.

## 8. Deine Beiträge
Was du schreibst und hochlädst, bleibt deins. Du erlaubst uns, es in dieser Community zu zeigen, und nichts darüber hinaus. Wollen wir es woanders verwenden, fragen wir dich vorher.

Lade nur hoch, was du zeigen darfst. Schreib nichts über andere, was sie nicht wollen, und teile keine Zugangsdaten.

## 9. Hausregeln
Für alle gelten die Hausregeln. Du findest sie unten auf jeder Seite. Verboten ist außerdem, was gegen das Gesetz verstößt. Ändern sich die Hausregeln, schreiben wir es dir.

## 10. Wenn jemand gegen Regeln verstößt
Beiträge kann jeder melden, auch ohne Konto. Über eine Meldung entscheidet immer ein Mensch, nie eine Software. In der Regel entscheiden wir innerhalb von {report_days} Tagen.

Je nach Schwere können wir einen Beitrag ausblenden oder entfernen, verwarnen, für 1 bis 30 Tage pausieren oder ausschließen. Wer pausiert ist, kann lesen, aber nicht schreiben. Die Mitgliedschaft läuft dann weiter.

Du erfährst immer, was entschieden wurde, warum und nach welcher Regel. Du kannst innerhalb von sechs Monaten widersprechen. Deinen Widerspruch liest möglichst jemand anderes als die Person, die entschieden hat.

## 11. Ausschluss
Nach einem Ausschluss berechnen wir nichts mehr. Endet die Mitgliedschaft dabei sofort, zahlen wir in der Regel die nicht genutzten Tage zurück. Wollen wir das nicht, sagen wir dir den Grund.

Dein Vertrag, deine Daten, dein Widerrufsrecht und dein Widerspruch bleiben dir auch dann zugänglich.

## 12. Haftung
Wir haften nach den gesetzlichen Vorschriften. Unsere Haftung für Schäden an Leben, Körper und Gesundheit sowie für Vorsatz und grobe Fahrlässigkeit ist nicht beschränkt.
`;

const WITHDRAWAL_DE = `
## Widerrufsbelehrung

### Widerrufsrecht
Sie haben das Recht, binnen vierzehn Tagen ohne Angabe von Gründen diesen Vertrag zu widerrufen.

Die Widerrufsfrist beträgt vierzehn Tage ab dem Tag des Vertragsabschlusses.

Um Ihr Widerrufsrecht auszuüben, müssen Sie uns ({legal}, {address}, Telefon: {phone}, E-Mail: {email}) mittels einer eindeutigen Erklärung (z. B. ein mit der Post versandter Brief oder eine E-Mail) über Ihren Entschluss, diesen Vertrag zu widerrufen, informieren. Sie können dafür das beigefügte Muster-Widerrufsformular verwenden, das jedoch nicht vorgeschrieben ist.

Sie können Ihr Widerrufsrecht auch online unter „Vertrag widerrufen“ (unten auf jeder Seite unserer Website) ausüben. Wenn Sie diese Online-Funktion nutzen, übermitteln wir Ihnen auf einem dauerhaften Datenträger (z. B. durch eine E-Mail) unverzüglich eine Eingangsbestätigung mit Informationen zum Inhalt der Widerrufserklärung sowie dem Datum und der Uhrzeit ihres Eingangs.

Zur Wahrung der Widerrufsfrist reicht es aus, dass Sie die Mitteilung über die Ausübung des Widerrufsrechts vor Ablauf der Widerrufsfrist absenden.

### Folgen des Widerrufs
Wenn Sie diesen Vertrag widerrufen, haben wir Ihnen alle Zahlungen, die wir von Ihnen erhalten haben, einschließlich der Lieferkosten (mit Ausnahme der zusätzlichen Kosten, die sich daraus ergeben, dass Sie eine andere Art der Lieferung als die von uns angebotene, günstigste Standardlieferung gewählt haben), unverzüglich und spätestens binnen vierzehn Tagen ab dem Tag zurückzuzahlen, an dem die Mitteilung über Ihren Widerruf dieses Vertrags bei uns eingegangen ist. Für diese Rückzahlung verwenden wir dasselbe Zahlungsmittel, das Sie bei der ursprünglichen Transaktion eingesetzt haben, es sei denn, mit Ihnen wurde ausdrücklich etwas anderes vereinbart; in keinem Fall werden Ihnen wegen dieser Rückzahlung Entgelte berechnet.

Haben Sie verlangt, dass die Dienstleistungen während der Widerrufsfrist beginnen soll, so haben Sie uns einen angemessenen Betrag zu zahlen, der dem Anteil der bis zu dem Zeitpunkt, zu dem Sie uns von der Ausübung des Widerrufsrechts hinsichtlich dieses Vertrags unterrichten, bereits erbrachten Dienstleistungen im Vergleich zum Gesamtumfang der im Vertrag vorgesehenen Dienstleistungen entspricht.

## Was das für deine Mitgliedschaft heißt
Du kannst in jedem Fall 14 Tage lang widerrufen, auch wenn du schon etwas gelesen, angesehen oder geladen hast.

Hast du verlangt, dass wir sofort beginnen, zahlst du die Tage bis zu deinem Widerruf. Den Rest bekommst du zurück. Hast du das nicht verlangt, bekommst du alles zurück.
`;

const PRIVACY_DE = `
## Verantwortlich
{legal}, {address}, {email}

## Dein Konto
Wir speichern deinen Namen, deine E-Mail-Adresse, deine Sprache und deine Angabe, dass du 18 oder älter bist. Wir brauchen das, um dich anzumelden und dir zu deiner Mitgliedschaft zu schreiben (Art. 6 Abs. 1 lit. b DSGVO). Du meldest dich mit einem Link an, den wir dir schicken. Ein Passwort gibt es nicht. Eine angeforderte Anmeldung löschen wir nach 30 Tagen.

## Aufnahme
Fragen wir beim Beitritt etwas, liest nur unser Team deine Antworten. Nehmen wir dich auf, löschen wir sie {answers_days} Tage danach. Nehmen wir dich nicht auf, löschen wir deine Anfrage mit den Antworten nach 90 Tagen.

## Dein Kärtchen und deine Beiträge
Dein Name, dein Bild und was du über dich schreibst, sehen die anderen Mitglieder. Deine Beiträge sehen alle, denen der Raum offensteht. In der Mitgliederliste stehst du nur, solange du das willst (Art. 6 Abs. 1 lit. b DSGVO).

## Was unser Team sieht
Unser Team sieht, wann du zuletzt da warst und wie viel du geschrieben hast, damit es sich melden kann, wenn jemand still geworden ist. Es kann sich zu dir eine Notiz machen. Was du liest, zeichnen wir nicht auf. Unser Interesse daran ist, die Community gut zu betreuen (Art. 6 Abs. 1 lit. f DSGVO). Dem kannst du widersprechen.

## Zahlungen
Wir speichern, welche Mitgliedschaft du hast und was du bezahlt hast (Art. 6 Abs. 1 lit. b DSGVO). Kartendaten sehen wir nie. Die Zahlung übernimmt [Zahlungsdienst]. Rechnungen und Zahlungsbelege bewahren wir so lange auf, wie das Steuerrecht es verlangt, in Deutschland acht bis zehn Jahre (Art. 6 Abs. 1 lit. c DSGVO). Welches Angebot du angenommen hast, bewahren wir [13 Jahre] auf.

## Meldungen und Entscheidungen
Meldest du etwas, speichern wir deine Meldung, deinen Namen und deine E-Mail-Adresse, wenn du sie angibst. Nur unser Team sieht, wer gemeldet hat. Wer gemeldet wurde, erfährt es von uns nicht.

Meldungen, Entscheidungen und Widersprüche löschen wir nach zwölf Monaten. Wir brauchen sie, um Pflichten aus dem Gesetz zu erfüllen und Streit zu klären (Art. 6 Abs. 1 lit. c und f DSGVO).

## E-Mails
Zu deiner Mitgliedschaft schreiben wir dir per E-Mail (Art. 6 Abs. 1 lit. b DSGVO). Den Wochenbrief bekommst du nur, wenn du zustimmst (Art. 6 Abs. 1 lit. a DSGVO). Welche E-Mails du sonst willst, stellst du in deinem Konto ein. Verschickte E-Mails löschen wir nach zwölf Monaten.

## Empfänger
[Hosting-Anbieter, E-Mail-Dienst, Zahlungsdienst und Dienst für Videoanrufe, jeweils mit Sitz. Sitzt einer außerhalb der EU: auf welcher Grundlage die Daten dorthin dürfen]

## Wenn du dein Konto löschst
Dein Name, dein Bild, deine E-Mail-Adresse und die Bilder deiner Beiträge verschwinden. Ob auch die Texte verschwinden oder unter „Ehemaliges Mitglied“ stehen bleiben, entscheidest du dabei selbst. Antworten von anderen bleiben stehen. Rechnungen behalten wir so lange, wie wir müssen. Was andere über dich geschrieben haben, bleibt, bis du uns sagst, dass es wegsoll.

## Deine Rechte
Du kannst in deinem Konto deine Daten herunterladen und dein Konto löschen. Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Datenübertragbarkeit und Widerspruch. Eine Einwilligung kannst du jederzeit widerrufen. Du kannst dich bei einer Datenschutzbehörde beschweren: [zuständige Behörde].
`;

const ACCESS_DE = `
## Erklärung zur Barrierefreiheit
{community} möchte, dass alle diese Seiten nutzen können. Sie sind nach den Web Content Accessibility Guidelines (WCAG) 2.2, Stufe AA, gestaltet.

## Worum es geht
Auf diesen Seiten kannst du lesen und schreiben, dich zu Terminen anmelden, Aufzeichnungen ansehen und eine Mitgliedschaft abschließen, kündigen und widerrufen. Sie sind so gebaut, dass alles mit der Tastatur und mit einem Screenreader geht und Texte sich vergrößern lassen.

## Was noch nicht barrierefrei ist
Bilder und Dateien laden Mitglieder selbst hoch. Nicht jedes Bild ist beschrieben, und nicht jede Aufzeichnung hat Untertitel.
[Was du sonst kennst, und bis wann du es ändern willst]

## Rückmeldung
Du kommst irgendwo nicht weiter? Schreib an {email} oder ruf an: {phone}.

## Marktüberwachung
[Nur, wenn das Barrierefreiheitsstärkungsgesetz für dich gilt, also ab zehn Beschäftigten oder mit mehr als zwei Millionen Euro Jahresumsatz und Bilanzsumme]

Marktüberwachungsstelle der Länder für die Barrierefreiheit von Produkten und Dienstleistungen (MLBF), Carl-Miller-Straße 6, 39112 Magdeburg, kontakt@mlbf-barrierefrei.de
`;

const NOTICE_UK = `
## Who we are
{legal}
{address}

## Contact
E-mail: {email}
Phone: {phone}

## Company details
[Company number and place of registration, if you have one]
[VAT number, if you have one]

## If something is wrong
Anybody can tell us about a post, with or without an account: use "Report something" at the foot of every page, or write to {contact}. A person reads it. [Name of the person who answers for safety in this community]
`;

const TERMS_BODY = (own: string) => `
## 1. Who you deal with
Your contract is with {legal}, {address}.

## 2. What you get
A membership opens spaces, events and other content of {community}. What belongs to which level is written on the offer and in the e-mail you get when you join. You must be 18 or older to join.

## 3. Price and payment
Our prices page says what each level costs. You pay ahead for each period, on the page of [payment service].

${own}

## 6. New prices
A new price applies to you only once you have agreed to it. If you don't answer, your price stays as it is.

## 7. If something changes
If a space goes, or your level changes to your disadvantage, we write to you at least 30 days before. For 30 days after that you can leave free of charge and get the unused days back.

## 8. What you post
What you write and upload stays yours. You allow us to show it in this community, and nothing more. If we want to use it elsewhere, we ask you first.

Only upload what you are allowed to show. Don't write about others what they wouldn't want, and don't share your sign-in.

## 9. House rules
The house rules apply to everybody. You find them at the foot of every page. Anything against the law isn't allowed either. If the house rules change, we write to you.

## 10. When somebody breaks a rule
Anybody can report a post, also without an account. A person always decides about a report, never software. We usually decide within {report_days} days, and within 48 hours if an intimate picture was shown without permission.

Depending on how serious it is, we may hide or remove a post, warn somebody, pause them for 1 to 30 days, or ban them. Somebody who is paused can read and not write. Their membership runs on.

You always learn what was decided, why, and by which rule. You can object within six months. Where possible, somebody else than the person who decided reads your objection.
`;

const TERMS_UK = `${TERMS_BODY(`## 4. When it starts
If you ask us to begin at once when you join, your membership starts at once. If you don't, it starts after 14 days.

## 5. How long it runs, and how to end it
Your membership runs until you end it. You can end it at any time, for the end of the period you have paid for, or of the minimum term if there is one. Do it in your account, with the "Cancel a contract" link on every page, by e-mail or by letter. You don't need to sign in. We remind you before it renews, as the law asks.`)}
## 11. If you are banned
We charge nothing more. If your membership ends at once, we usually give the unused days back. If we don't, we tell you why. Your contract, your data, your right to cancel and your objection stay open to you.

## 12. Our liability
We are liable as the law provides. Nothing here limits our liability for death or personal injury caused by our negligence, for fraud, or for anything else the law does not let us limit.
`;

const WITHDRAWAL_UK = `
## Your right to cancel
You have the right to cancel a membership bought online within 14 days without giving any reason. The period ends 14 days after the day the contract was made.

To cancel, tell us ({legal}, {address}, {phone}, {email}) with a clear statement, for example an e-mail or a letter. You can use "Withdraw from a contract" on our pages, and we confirm by e-mail at once. You may use the model form, but you don't have to.

## What happens then
We give back all payments received from you, within 14 days after the day we are told, the way you paid.

If you asked us to begin during the 14 days, you pay a proportionate amount for the days until you told us. What you have read, watched or loaded by then changes nothing.

## After a free trial or a long renewal
[For memberships made from 1 January 2027 the law gives another 14 days after a free trial becomes a paid membership, and after a renewal for twelve months or more. Check the wording that applies to you.]
`;

const PRIVACY_UK = `
## Who is responsible
{legal}, {address}, {email}

## Your account
We keep your name, your e-mail address, your language and your word that you are 18 or older, to sign you in and to write to you about your membership. We need them for our contract with you. You sign in with a link we send you. There is no password.

## Joining
If we ask you something when you join, only our team reads your answers. If we let you in, we delete them {answers_days} days after that. If we don't, we delete your request and the answers after 90 days.

## Your card and your posts
Other members see your name, your picture and what you write about yourself. Everybody a space is open to sees what you post there. You stand in the list of members only as long as you want to.

## What our team sees
Our team sees when you were last here and how much you have written, so that it can get in touch when somebody has gone quiet. It may keep a note about you. We don't record what you read. We have a legitimate interest in looking after the community well. You can object to this.

## Payments
We keep which membership you have and what you paid. We never see your card: [payment service] handles it. We keep invoices and payment records for as long as the law requires, usually six years.

## Reports and decisions
If you report something, we keep your report, and your name and e-mail address if you give them. Only our team sees who reported. We don't tell the person who was reported.

We delete reports, decisions and objections after twelve months.

## E-mails
We write to you about your membership. You get the weekly letter only if you agree to it. Choose the other e-mails in your account.

## Who receives your data
[Hosting, e-mail, payment and video call services, and where each is based]

## If you delete your account
Your name, your picture, your e-mail address and the pictures of your posts go. You choose whether the words of your posts go too or stay under "Former member". Answers by others stay. We keep invoices for as long as we must.

## Your rights
You can download your data and delete your account in your account. You can ask us for access, correction, erasure, restriction or portability, and object to how we use your data. You can complain to the Information Commissioner's Office.
`;

const ACCESS_EN = `
## Accessibility
{community} wants everybody to be able to use these pages. They are designed to meet the Web Content Accessibility Guidelines (WCAG) 2.2, level AA.

## What is not accessible yet
Members upload pictures and files themselves. Not every picture is described, and not every recording has subtitles.
[What else you know of, and by when you want to change it]

## Tell us
Are you stuck somewhere? Write to {email} or call {phone}.
`;

const NOTICE_US = `
## Who we are
{legal}
{address}

## Contact
E-mail: {email}
Phone: {phone}

## An intimate picture shown without permission
Is there an intimate picture of you here that you did not agree to, real or made by a machine? Use "Report something" at the foot of every page and choose "An intimate picture of someone". You don't need an account or a name. We take it down within 48 hours, with the copies we know of.

## Copyright
[Only if you have named an agent at the Copyright Office: the agent's name, address, phone and e-mail address]
If your work is shown here without your permission, use "Report something" and choose "My work was copied", or write to {contact}. We end the membership of people who do this again and again.
`;

const TERMS_US = `${TERMS_BODY(`## 4. When it starts
Your membership starts when you have paid, or on the day the offer says.

## 5. Your membership renews
Your membership renews at the price shown until you cancel it. You can cancel in your account, with the "Cancel a contract" link on every page, by e-mail to {email}, or by letter. You don't need to sign in. It then stays open until the end of the period you have paid for. [The reminders and the wording your state's law asks for]`)}
## 11. If you are banned
We charge nothing more. If your membership ends at once, we usually give the unused days back. If we don't, we tell you why. Your contract, your data and your objection stay open to you.

## 12. Liability
[In your lawyer's own words]
`;

const WITHDRAWAL_US = `
## Changing your mind
You can take back a membership bought online within 14 days without giving any reason. Use "Withdraw from a contract" at the foot of every page, or write to {email} or to {legal}, {address}.

We give back what you paid. If you asked us to begin at once, you pay for the days until you told us.

[Your state's own right to cancel, if its law gives one, in the words it sets]
`;

const PRIVACY_US = `
## Who we are
{legal}, {address}, {email}

## What we keep
Your name, your e-mail address, your language and your word that you are 18 or older; what you write and upload; which events you say yes to; which membership you have and what you paid. We never see your card: [payment service] handles it.

## Who sees it
Other members see your name, your picture and what you write about yourself, and everybody a space is open to sees what you post there. Our team also sees when you were last here and how much you have written, and may keep a note about you. We don't record what you read.

## Reports
If you report something, only our team sees who reported. We delete reports, decisions and objections after twelve months.

## E-mails
We write to you about your membership. You get the weekly letter only if you agree to it, and every one of them has a way out.

## Who receives your data
[Hosting, e-mail, payment and video call services]. We don't sell your data.

## Children
This community is for adults. We don't knowingly keep anything about children.

## Your choices
You can download your data and delete your account in your account. The pictures of your posts go with it, and you choose whether the words go too or stay under "Former member"; answers by others stay. [Your state's own privacy rights, where its law applies to you]
`;

const draft = (profile: DraftProfile, language: Draft["language"], bodies: Record<DraftKind, string>): Draft[] =>
  (Object.entries(bodies) as [DraftKind, string][]).map(([kind, body]) => ({ profile, kind, language, body: body.trim() }));

export const DRAFTS: readonly Draft[] = [
  ...draft("de", "de-DE", { legal_notice: NOTICE_DE, terms: TERMS_DE, withdrawal_info: WITHDRAWAL_DE, privacy: PRIVACY_DE, accessibility: ACCESS_DE }),
  ...draft("uk", "en-GB", { legal_notice: NOTICE_UK, terms: TERMS_UK, withdrawal_info: WITHDRAWAL_UK, privacy: PRIVACY_UK, accessibility: ACCESS_EN }),
  ...draft("us", "en-US", { legal_notice: NOTICE_US, terms: TERMS_US, withdrawal_info: WITHDRAWAL_US, privacy: PRIVACY_US, accessibility: ACCESS_EN }),
];
export const draftsFor = (profile: string): readonly Draft[] => DRAFTS.filter((d) => d.profile === profile);
const PROFILE: Record<string, DraftProfile> = { DE: "de", GB: "uk", UK: "uk", US: "us" };
/** The law a community's texts are drafted for: what the owner chose, else the one its country belongs to, else none. */
export function profileOf(settings: Row): DraftProfile | null {
  const chosen = String(settings["legal_profile"] ?? "");
  return chosen === "de" || chosen === "uk" || chosen === "us" ? chosen : (PROFILE[String(settings["country"] ?? "").trim().toUpperCase()] ?? null);
}

/** The community's own facts in their places; one it has not typed yet stays as a bracket to fill. */
export function filled(d: Draft, settings: Row): string {
  const word = (column: string) => (settings[column] === null || settings[column] === undefined || String(settings[column]).trim() === "" ? null : String(settings[column]).trim());
  const holes: Record<string, string | null> = {
    community: word("name"),
    legal: word("legal_name"),
    address: word("address"),
    email: word("email"),
    phone: word("phone"),
    contact: word("contact_reports") ?? word("email"),
    report_days: word("report_days") ?? "7",
    answers_days: word("answers_days") ?? "90",
  };
  const german = d.language === "de-DE";
  const named: Record<string, string> = german ? { community: "Name der Community", legal: "Name und Rechtsform", address: "Anschrift", email: "E-Mail-Adresse", phone: "Telefonnummer", contact: "E-Mail-Adresse" } : { community: "name of the community", legal: "your legal name", address: "address", email: "e-mail address", phone: "phone number", contact: "e-mail address" };
  return d.body.replace(/\{([a-z_]+)\}/g, (_all, hole: string) => holes[hole] ?? `[${named[hole] ?? hole}]`);
}
