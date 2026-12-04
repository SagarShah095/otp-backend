const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;

/**
 * Normalizes and validates an Indian mobile number.
 * Accepts formats such as:
 * - "9876543210"
 * - "+919876543210"
 * - "+91 98765 43210"
 * - "919876543210"
 * - "09876543210"
 */
function normalizeIndianMobile(input) {
  if (input === undefined || input === null) {
    return { valid: false, message: 'Mobile number is required.' };
  }

  let digits = String(input).replace(/\D/g, '');

  if (digits.length === 12 && digits.startsWith('91')) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }

  if (!INDIAN_MOBILE_REGEX.test(digits)) {
    return {
      valid: false,
      message: 'Please enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.',
    };
  }

  return {
    valid: true,
    mobile10: digits,
    e164: `+91${digits}`,
    formatted: `+91 ${digits}`,
    msg91Identifier: `91${digits}`,
  };
}

/**
 * Returns common formatted representations of a normalized 10-digit Indian mobile
 * so duplicate checks match legacy Customer.phone entries as well.
 */
function getMobileVariants(mobile10) {
  return [
    mobile10,
    `91${mobile10}`,
    `+91${mobile10}`,
    `+91 ${mobile10}`,
    `0${mobile10}`,
  ];
}

module.exports = {
  normalizeIndianMobile,
  getMobileVariants,
};
