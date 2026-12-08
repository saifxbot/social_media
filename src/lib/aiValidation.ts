import 'server-only';
import { extractJsonArray } from './extractJsonArray';

/**
 * AI Response Validation Rules
 */
export interface ValidationRules {
  minLength?: number;
  maxLength?: number;
  format?: 'text' | 'json_array' | 'json_object';
  arrayCount?: number; // Expected number of items for arrays
  arrayMinCount?: number; // Minimum items required
  contentRules?: {
    noUrls?: boolean;
    noEmails?: boolean;
    noPhone?: boolean;
    maxEmojis?: number;
    allowEmpty?: boolean; // Allow empty strings in arrays
  };
}

/**
 * Validation Result
 */
export interface ValidationResult {
  valid: boolean;
  errors: string[];
  sanitized?: string | string[];
  parsedArray?: string[]; // For JSON arrays
}

/**
 * Validate AI-generated response against specified rules
 *
 * @param response - Raw AI response to validate
 * @param rules - Validation rules to apply
 * @returns ValidationResult with status and sanitized content
 *
 * @example
 * const result = await validateAIResponse(aiOutput, {
 *   minLength: 20,
 *   maxLength: 500,
 *   format: 'text',
 *   contentRules: { noUrls: true, maxEmojis: 5 }
 * });
 *
 * if (!result.valid) {
 *   // Use fallback content
 *   return getFallbackContent();
 * }
 */
export function validateAIResponse(response: string, rules: ValidationRules): ValidationResult {
  const errors: string[] = [];

  // Basic null/undefined check
  if (!response || typeof response !== 'string') {
    return {
      valid: false,
      errors: ['Response is null, undefined, or not a string'],
    };
  }

  const sanitized = response.trim();

  // Format-specific validation
  if (rules.format === 'json_array') {
    return validateJsonArray(sanitized, rules, errors);
  }
  if (rules.format === 'json_object') {
    return validateJsonObject(sanitized, rules, errors);
  }
  // Text format validation
  return validateText(sanitized, rules, errors);
}

/**
 * Validate text format responses
 */
function validateText(text: string, rules: ValidationRules, errors: string[]): ValidationResult {
  // Length validation
  if (rules.minLength && text.length < rules.minLength) {
    errors.push(`Response too short: ${text.length} chars (minimum: ${rules.minLength})`);
  }

  if (rules.maxLength && text.length > rules.maxLength) {
    errors.push(`Response too long: ${text.length} chars (maximum: ${rules.maxLength})`);
    // Truncate if too long
    text = text.substring(0, rules.maxLength);
  }

  // Content rules validation
  if (rules.contentRules) {
    const contentErrors = validateContentRules(text, rules.contentRules);
    errors.push(...contentErrors);
  }

  // Sanitization
  text = sanitizeText(text);

  return {
    valid: errors.length === 0,
    errors,
    sanitized: errors.length === 0 ? text : undefined,
  };
}

/**
 * Validate JSON array format responses
 */
function validateJsonArray(response: string, rules: ValidationRules, errors: string[]): ValidationResult {
  // Try to extract JSON array
  const items = extractJsonArray(response);

  if (!items || items.length === 0) {
    errors.push('Invalid JSON array format or empty array');
    return { valid: false, errors };
  }

  // Count validation
  if (rules.arrayCount && items.length !== rules.arrayCount) {
    errors.push(`Expected ${rules.arrayCount} items, got ${items.length}`);
  }

  if (rules.arrayMinCount && items.length < rules.arrayMinCount) {
    errors.push(`Expected at least ${rules.arrayMinCount} items, got ${items.length}`);
  }

  // Validate each item
  const validatedItems: string[] = [];
  const itemErrors: string[] = [];

  for (let i = 0; i < items.length; i++) {
    const item = items[i];

    // Check for empty items
    if (!item || item.trim().length === 0) {
      if (!rules.contentRules?.allowEmpty) {
        itemErrors.push(`Item ${i + 1} is empty`);
        continue;
      }
    }

    // Length validation per item
    if (rules.minLength && item.length < rules.minLength) {
      itemErrors.push(`Item ${i + 1} too short: ${item.length} chars`);
      continue;
    }

    if (rules.maxLength && item.length > rules.maxLength) {
      itemErrors.push(`Item ${i + 1} too long: ${item.length} chars`);
      // Truncate but include
      validatedItems.push(item.substring(0, rules.maxLength));
      continue;
    }

    // Content rules per item
    if (rules.contentRules) {
      const contentErrors = validateContentRules(item, rules.contentRules);
      if (contentErrors.length > 0) {
        itemErrors.push(`Item ${i + 1}: ${contentErrors.join(', ')}`);
        continue;
      }
    }

    validatedItems.push(sanitizeText(item));
  }

  // If too many items failed, mark as invalid
  const failureRate = itemErrors.length / items.length;
  if (failureRate > 0.5) {
    errors.push(`Too many invalid items (${itemErrors.length}/${items.length})`);
    errors.push(...itemErrors.slice(0, 3)); // Show first 3 errors
  }

  return {
    valid: errors.length === 0 && validatedItems.length > 0,
    errors,
    sanitized: validatedItems.length > 0 ? validatedItems : undefined,
    parsedArray: validatedItems.length > 0 ? validatedItems : undefined,
  };
}

/**
 * Validate JSON object format responses
 */
function validateJsonObject(response: string, rules: ValidationRules, errors: string[]): ValidationResult {
  try {
    // Remove markdown code blocks if present
    const cleaned = response.replace(/```json\s*/gi, '').replace(/```\s*/g, '');

    const parsed = JSON.parse(cleaned);

    if (!parsed || typeof parsed !== 'object') {
      errors.push('Response is not a valid JSON object');
      return { valid: false, errors };
    }

    // Sanitize string values in object
    const sanitized = sanitizeObject(parsed);

    return {
      valid: true,
      errors: [],
      sanitized: JSON.stringify(sanitized),
    };
  } catch (error) {
    errors.push(`JSON parsing failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    return { valid: false, errors };
  }
}

/**
 * Validate content rules (URLs, emails, phone numbers, emojis)
 */
function validateContentRules(text: string, rules: NonNullable<ValidationRules['contentRules']>): string[] {
  const errors: string[] = [];

  // Check for URLs
  if (rules.noUrls) {
    const urlPattern = /https?:\/\/[^\s]+/gi;
    if (urlPattern.test(text)) {
      errors.push('Contains URLs (not allowed)');
    }
  }

  // Check for emails
  if (rules.noEmails) {
    const emailPattern = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/gi;
    if (emailPattern.test(text)) {
      errors.push('Contains email addresses (not allowed)');
    }
  }

  // Check for phone numbers
  if (rules.noPhone) {
    const phonePattern = /(\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/g;
    if (phonePattern.test(text)) {
      errors.push('Contains phone numbers (not allowed)');
    }
  }

  // Check emoji count
  if (rules.maxEmojis !== undefined) {
    const emojiPattern =
      /[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu;
    const emojis = text.match(emojiPattern) || [];
    if (emojis.length > rules.maxEmojis) {
      errors.push(`Too many emojis (${emojis.length} > ${rules.maxEmojis})`);
    }
  }

  return errors;
}

/**
 * Sanitize text by removing code blocks and extra whitespace
 */
function sanitizeText(text: string): string {
  return text
    .replace(/```json\s*/gi, '')
    .replace(/```\s*/g, '')
    .replace(/^\s+|\s+$/g, '')
    .replace(/\s+/g, ' ');
}

/**
 * Sanitize object by cleaning all string values
 */
function sanitizeObject(obj: any): any {
  if (typeof obj === 'string') {
    return sanitizeText(obj);
  }

  if (Array.isArray(obj)) {
    return obj.map((item) => sanitizeObject(item));
  }

  if (obj && typeof obj === 'object') {
    const sanitized: any = {};
    for (const key in obj) {
      sanitized[key] = sanitizeObject(obj[key]);
    }
    return sanitized;
  }

  return obj;
}

/**
 * Log validation failures for debugging
 */
export function logValidationFailure(endpoint: string, response: string, validation: ValidationResult): void {
  console.error('AI Response Validation Failed:', {
    endpoint,
    errors: validation.errors,
    responseLength: response.length,
    responsePreview: response.substring(0, 200),
    timestamp: new Date().toISOString(),
  });
}
