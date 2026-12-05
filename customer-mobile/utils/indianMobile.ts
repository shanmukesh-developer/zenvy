/**
 * Typed, pasted or autofilled mobile number -> the 10-digit Indian number.
 * "+91 98765 43210", "09876543210" and "919876543210" all give "9876543210"; plain typing keeps the first 10 digits.
 * (Before: the first 10 digits were kept, so a pasted "+91..." became "9198765432" - a wrong but valid-looking number.)
 */
export const tenDigitMobile = (text: string): string => {
  const d = String(text || '').replace(/\D/g, '');
  // Exact paste shapes only, so one extra typed digit after a number that starts with 9 1 never shifts it.
  if (d.length === 12 && d.startsWith('91')) return d.slice(2);
  if (d.length === 11 && d.startsWith('0')) return d.slice(1);
  if (d.length === 13 && d.startsWith('091')) return d.slice(3);
  return d.slice(0, 10);
};

/** maxLength for a mobile field: room for "+91 98765 43210" so a paste is not cut before it is cleaned. */
export const MOBILE_INPUT_MAX = 16;
