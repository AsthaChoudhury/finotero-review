export type EntityType = 'SOLE_PROPRIETORSHIP' | 'PRIVATE_LIMITED_COMPANY' | 'PARTNERSHIP_FIRM_LLP';

export const ENTITY_TYPE_LABELS: Record<EntityType, string> = {
    SOLE_PROPRIETORSHIP: 'Sole Proprietorship',
    PRIVATE_LIMITED_COMPANY: 'Private Limited Company',
    PARTNERSHIP_FIRM_LLP: 'Partnership Firm/LLP',
};

export interface Company {
    id: string;
    name: string;
    entityType: EntityType;
    contactPhone: string;
    contactEmail: string;
    createdAt: string;
    updatedAt: string;
}
export const DEFAULT_ENTITY_TYPE: EntityType = 'PRIVATE_LIMITED_COMPANY';
