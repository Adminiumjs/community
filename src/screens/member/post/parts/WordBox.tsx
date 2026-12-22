/** A field for many words, whose caret the page may ask for. */
import type { ReactNode, Ref, TextareaHTMLAttributes } from "react";

import { Field } from "../../../../components/ui.tsx";

export const WordBox = ({ box, label, hint, error, rows = 3, ...rest }: { box: Ref<HTMLTextAreaElement>; label: ReactNode; hint?: ReactNode; error?: ReactNode } & TextareaHTMLAttributes<HTMLTextAreaElement>) => (
  <Field label={label} hint={hint} error={error}>{(p) => <textarea ref={box} className="in" rows={rows} style={{ minHeight: `calc(${String(rows)} * 1.45em + 24px)` }} dir="auto" {...rest} {...p} />}</Field>
);
