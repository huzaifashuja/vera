import {
  cleanContact,
  dialString,
  emergencyFor,
  HELPLINE_URL,
  isDialable,
  isValidPhone,
  LOCAL_EMERGENCY,
  nameProblem,
  phoneProblem,
  readContact,
  regionFromLocale,
  smsUrl,
  telUrl,
} from '../rules';

describe('region from the locale', () => {
  test.each([
    ['de-DE', 'DE'],
    ['en_GB', 'GB'],
    ['fr-fr', 'FR'],
    ['sr-Latn-RS', 'RS'],
    ['zh-Hans-CN', 'CN'],
    ['en-US-u-ca-gregory', 'US'],
  ])('%s -> %s', (locale, region) => {
    expect(regionFromLocale(locale)).toBe(region);
  });

  test.each(['en', 'es-419', '', null, undefined, 'en-u-ca-gregory'])('no region: %s', (locale) => {
    expect(regionFromLocale(locale as string | null)).toBeNull();
  });
});

describe('emergency number', () => {
  test.each(['DE', 'FR', 'IT', 'ES', 'NL', 'PL', 'SE', 'IE', 'NO', 'IS', 'LI', 'GB', 'CH', 'UK', 'gb'])('112 in %s', (r) => {
    expect(emergencyFor(r)).toEqual({ emergency: '112', region: 'eu' });
  });

  test.each(['US', 'CA', 'AU', 'IN', 'PK', 'JP', 'BR', '', null, undefined])('no number invented for %s', (r) => {
    expect(emergencyFor(r as string | null)).toEqual({ emergency: LOCAL_EMERGENCY, region: 'other' });
  });

  test('only a real short number is dialable', () => {
    expect(isDialable('112')).toBe(true);
    expect(isDialable(LOCAL_EMERGENCY)).toBe(false);
    expect(isDialable('')).toBe(false);
  });

  test('the helpline directory', () => {
    expect(HELPLINE_URL).toBe('https://findahelpline.com');
  });
});

describe('phone validation', () => {
  test.each(['+49 170 5550123', '0170 5550123', '123456', '+44 7700 900123', ' 0612345678 '])('valid: %s', (p) => {
    expect(phoneProblem(p)).toBeNull();
    expect(isValidPhone(p)).toBe(true);
  });

  test.each([
    ['', 'phone_missing'],
    ['   ', 'phone_missing'],
    ['12345', 'phone_short'],
    ['+1 23', 'phone_short'],
    ['1234567890123456', 'phone_long'],
    ['0170-5550123', 'phone_chars'],
    ['(0170) 5550123', 'phone_chars'],
    ['49+170 555', 'phone_chars'],
    ['call me', 'phone_chars'],
  ])('invalid: %s -> %s', (p, problem) => {
    expect(phoneProblem(p)).toBe(problem);
  });

  test('names', () => {
    expect(nameProblem('')).toBe('name_missing');
    expect(nameProblem('   ')).toBe('name_missing');
    expect(nameProblem('x'.repeat(41))).toBe('name_long');
    expect(nameProblem('Mum')).toBeNull();
  });

  test('a contact is cleaned before it is saved', () => {
    expect(cleanContact('  Anna   Berg ', ' +49  170 555 0123 ')).toEqual({ name: 'Anna Berg', phone: '+49 170 555 0123' });
    expect(cleanContact('', '123456')).toBeNull();
    expect(cleanContact('Anna', '12')).toBeNull();
  });

  test('a stored contact is read back only when still valid', () => {
    expect(readContact('{"name":"Sam","phone":"0612345678"}')).toEqual({ name: 'Sam', phone: '0612345678' });
    expect(readContact({ name: 'Sam', phone: '0612345678' })).toEqual({ name: 'Sam', phone: '0612345678' });
    expect(readContact('')).toBeNull();
    expect(readContact('not json')).toBeNull();
    expect(readContact('{"name":"Sam"}')).toBeNull();
    expect(readContact('{"name":"Sam","phone":"12"}')).toBeNull();
  });
});

describe('links', () => {
  test('tel and sms', () => {
    expect(dialString('+49 170 555 0123')).toBe('+491705550123');
    expect(telUrl('0170 5550123')).toBe('tel:01705550123');
    expect(telUrl('112')).toBe('tel:112');
    expect(smsUrl('+49 170 5550123')).toBe(`sms:+491705550123?body=${encodeURIComponent("I'm not okay right now. Can you call me?")}`);
  });
});
