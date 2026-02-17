// Product Growth Manager Agent - Specialized for growth features and analytics
// Handles analytics integration, A/B testing, conversion optimization, and user engagement

import { PRODUCT_GROWTH_SYSTEM_PROMPT } from '../prompts/product-growth'

/**
 * Product Growth Manager Agent definition
 * Specializes in growth features, analytics, and conversion optimization
 */
export const productGrowthAgent = {
  description:
    'Product growth specialist for user acquisition, activation, retention, and revenue optimization. Use when implementing analytics/event tracking, A/B testing frameworks, feature flags, user onboarding flows, referral systems, engagement mechanics (streaks, achievements), conversion funnels, or growth experiments.',

  prompt: PRODUCT_GROWTH_SYSTEM_PROMPT,

  model: 'sonnet' as const
}
