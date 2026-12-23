/**
 * Pictures from inside, by address: Adminium gives the addresses of a whole page of rows in one answer, and asks at the gate
 * again each time a browser loads one. What a page asks for in the same moment goes in one question.
 */
export interface ShotLink { id: string; n: number; url: string; small: string; expiresAt: number }
type Ask = (door: string, column: string, ids: string[]) => Promise<ShotLink[]>;
/** So many rows in one question. */
const MOST = 100;
/** An address is not handed out in its last minute. */
const SPARE_MS = 60_000;
interface Wish { id: string; done: (links: ShotLink[]) => void; failed: (error: unknown) => void }

export class Shots {
  private readonly ask: Ask;
  private readonly known = new Map<string, ShotLink[]>();
  private readonly waiting = new Map<string, Wish[]>();
  constructor(ask: Ask) {
    this.ask = ask;
  }
  /** The address of the `n`th picture of a row; null: there is none, or it is not theirs to see. `anew`: the one they had is over. */
  async of(door: string, column: string, id: string, n: number, small: boolean, anew = false): Promise<string | null> {
    const list = `${door}/${column}`;
    const key = `${list}/${id}`;
    const kept = anew ? undefined : this.known.get(key);
    const links = kept?.every((l) => l.expiresAt - SPARE_MS > Date.now()) === true && kept.length > 0 ? kept : await new Promise<ShotLink[]>((done, failed) => {
      const wishes = this.waiting.get(list) ?? [];
      if (wishes.length === 0) {
        this.waiting.set(list, wishes);
        setTimeout(() => void this.send(door, column), 0);
      }
      wishes.push({ id, done, failed });
    });
    const link = links.find((l) => l.n === n);
    return link === undefined ? null : small ? link.small : link.url;
  }
  private async send(door: string, column: string): Promise<void> {
    const list = `${door}/${column}`;
    const wishes = this.waiting.get(list) ?? [];
    this.waiting.delete(list);
    const ids = [...new Set(wishes.map((w) => w.id))];
    for (let i = 0; i < ids.length; i += MOST) {
      const some = new Set(ids.slice(i, i + MOST));
      const theirs = wishes.filter((w) => some.has(w.id));
      try {
        const links = await this.ask(door, column, [...some]);
        for (const id of some) this.known.set(`${list}/${id}`, links.filter((l) => l.id === id));
        for (const w of theirs) w.done(links.filter((l) => l.id === w.id));
      } catch (error) {
        for (const w of theirs) w.failed(error);
      }
    }
  }
}
