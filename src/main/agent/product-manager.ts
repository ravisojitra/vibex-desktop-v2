// Product Manager Agent - Specialized for product strategy and feature development
// Handles requirements gathering, feature scoping, prioritization, and product specifications

import { PRODUCT_MANAGER_SYSTEM_PROMPT } from '../prompts/product-manager'

/**
 * Product Manager Agent definition
 * Specializes in product strategy, requirements, and feature development
 */
export const productManagerAgent = {
    description:
        'Product strategy specialist for requirements gathering, feature scoping, and product specifications. Use when defining user stories, creating PRDs, prioritizing features, analyzing user needs, scoping MVP requirements, planning product roadmaps, writing acceptance criteria, or translating business requirements into technical specifications.',

    prompt: PRODUCT_MANAGER_SYSTEM_PROMPT,

    model: 'sonnet' as const
}
