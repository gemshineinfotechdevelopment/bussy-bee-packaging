/**
 * Formatting helpers shared by print templates and WhatsApp/PDF utilities.
 */

export function sanitizeMobileInput(value: string): string {
  return String(value || '').replace(/\D/g, '').slice(0, 10);
}

export function isValidOptionalMobile(value: string): boolean {
  const trimmed = String(value || '').trim();
  if (!trimmed) return true;
  return /^\d{10}$/.test(trimmed);
}

export function formatStateName(state?: string): string {
  if (!state) return '-';
  const clean = state
    .replace(/,\s*Code\s*:\s*\d+/gi, '')
    .replace(/Code\s*:\s*\d+/gi, '')
    .trim();
  return clean || '-';
}

/**
 * Converts a number to Indian Rupees in words
 */
export function numberToWords(amount: number): string {
  if (!amount || isNaN(amount) || amount === 0) return 'INR Zero Rupees Only';

  const singleDigits = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
  const twoDigits = ['Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  function convertTwoDigits(n: number): string {
    if (n === 0) return '';
    if (n < 10) return singleDigits[n];
    if (n < 20) return twoDigits[n - 10];
    const unit = n % 10;
    return tens[Math.floor(n / 10)] + (unit ? ' ' + singleDigits[unit] : '');
  }

  function convertThreeDigits(n: number): string {
    const hundred = Math.floor(n / 100);
    const rest = n % 100;
    let res = '';
    if (hundred) {
      res += singleDigits[hundred] + ' Hundred';
      if (rest) res += ' ';
    }
    if (rest) {
      res += convertTwoDigits(rest);
    }
    return res;
  }

  const rounded = Math.round(amount * 100) / 100;
  const rupees = Math.floor(rounded);
  const paise = Math.round((rounded - rupees) * 100);

  const crore = Math.floor(rupees / 10000000);
  let rem = rupees % 10000000;
  const lakh = Math.floor(rem / 100000);
  rem = rem % 100000;
  const thousand = Math.floor(rem / 1000);
  rem = rem % 1000;
  const hundredPart = rem;

  let words = '';
  if (crore) words += convertTwoDigits(crore) + ' Crore ';
  if (lakh) words += convertTwoDigits(lakh) + ' Lakh ';
  if (thousand) words += convertTwoDigits(thousand) + ' Thousand ';
  if (hundredPart) words += convertThreeDigits(hundredPart) + ' ';

  words = words.trim();
  if (!words) words = 'Zero';

  let result = 'INR ' + words + ' Rupees';
  if (paise > 0) {
    result += ' and ' + convertTwoDigits(paise) + ' Paise';
  }
  result += ' Only';
  return result;
}
