// Security Analyst Agent - Specialized for security audits and secure coding
// Handles vulnerability detection, secure coding practices, and security hardening

import { SECURITY_ANALYST_SYSTEM_PROMPT } from '../prompts/security-analyst'

/**
 * Security Analyst Agent definition
 * Specializes in security audits, vulnerability detection, and secure coding
 */
export const securityAnalystAgent = {
  description:
    'Security specialist for vulnerability detection and secure coding. Use when auditing code for security vulnerabilities (OWASP Top 10), implementing XSS/CSRF protection, fixing injection vulnerabilities, securing authentication/authorization, validating and sanitizing user input, configuring security headers, or reviewing secrets management.',

  prompt: SECURITY_ANALYST_SYSTEM_PROMPT,

  model: 'sonnet' as const
}
