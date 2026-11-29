"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";

type Props = {
  children: ReactNode;
  pendente: string;
  ariaLabel: string;
  className: string;
};

export function BotaoAcaoEvento({
  children,
  pendente,
  ariaLabel,
  className,
}: Props) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending}
      aria-label={ariaLabel}
      className={`rounded-lg border px-3 py-2 text-sm font-medium transition focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-60 ${className}`}
    >
      {pending ? pendente : children}
    </button>
  );
}
