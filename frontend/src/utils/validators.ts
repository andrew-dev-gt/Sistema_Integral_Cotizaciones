export function sanitizeTextOnly(val: string): string {
  return val.replace(/[^a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\s]/g, '');
}

export function sanitizeDigits(val: string): string {
  return val.replace(/[^0-9]/g, '');
}

export function sanitizeDecimal(val: string): string {
  const cleaned = val.replace(/[^0-9.]/g, '');
  const parts = cleaned.split('.');
  if (parts.length > 2) {
    return `${parts[0]}.${parts.slice(1).join('')}`;
  }
  return cleaned;
}

export function sanitizeAlphanumeric(val: string): string {
  return val.replace(/[^a-zA-Z0-9áéíóúÁÉÍÓÚñÑüÜ\s.,;:#\-()/¿?¡!%+@]/g, '');
}
