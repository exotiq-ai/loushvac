import parsePhoneNumber from 'libphonenumber-js/min';

// A valid US numbering pattern is not proof that a number is reachable.
export function isValidPhone(input: string): boolean {
  const value = input.trim();
  if (value.length > 48 || /[\r\n]/.test(value)) return false;
  const main = value.replace(/\s*(?:ext(?:ension)?\.?|x|#)\s*\d{1,8}$/i, '').trim();
  if (!/^(?:\+?1[ .-]*)?(?:\(\d{3}\)|\d{3})[ .-]*\d{3}[ .-]*\d{4}$/.test(main)) return false;
  const phone = parsePhoneNumber(main, { defaultCountry: 'US', extract: false });
  return phone?.country === 'US' && phone.nationalNumber.length === 10 && phone.isValid();
}
