/**
 * Formats a number as Chilean Peso (CLP).
 * Example: 1290000 → "$1.290.000"
 */
export function formatPrice(amount: number): string {
  return '$' + amount.toLocaleString('es-CL', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
}
