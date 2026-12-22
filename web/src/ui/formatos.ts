const dois = (n: number) => String(n).padStart(2, "0");

/** Epoch (s) -> "dd/mm/aaaa hh:mm" no fuso do navegador. */
export function dataHora(epoch: number): string {
  const d = new Date(epoch * 1000);
  return `${dois(d.getDate())}/${dois(d.getMonth() + 1)}/${d.getFullYear()} ${dois(d.getHours())}:${dois(d.getMinutes())}`;
}

export const plural = (n: number, um: string, varios: string) => (n === 1 ? um : varios);
