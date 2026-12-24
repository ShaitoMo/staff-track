import { CreateGuideFolderSchema, CreateSectionTypeSchema, UpdateGuideFolderSchema, UpdateGuideImageSchema, UpdateSectionTypeSchema } from '@/types/shelf-guide'

describe('shelf-guide names in both languages', () => {
    it.each([
        ['section type', CreateSectionTypeSchema],
        ['folder', CreateGuideFolderSchema],
    ])('requires both names for a new %s', (_what, schema) => {
        expect(schema.safeParse({ name: 'Cheese' }).success).toBe(false)
        expect(schema.safeParse({ nameAr: 'الأجبان' }).success).toBe(false)
        expect(schema.safeParse({ name: 'Cheese', nameAr: '  ' }).success).toBe(false)
        expect(schema.safeParse({ name: 'Cheese', nameAr: ' الأجبان ' })).toMatchObject({ success: true, data: { nameAr: 'الأجبان' } })
    })

    it('lets a rename send only the Arabic name', () => {
        expect(UpdateSectionTypeSchema.safeParse({ nameAr: 'الأجبان' }).success).toBe(true)
        expect(UpdateGuideFolderSchema.safeParse({ nameAr: 'الأجبان' }).success).toBe(true)
        expect(UpdateGuideFolderSchema.safeParse({ nameAr: '' }).success).toBe(false)
    })

    it('keeps photo titles optional: a blank Arabic title clears it', () => {
        expect(UpdateGuideImageSchema.safeParse({ titleAr: ' ' })).toMatchObject({ success: true, data: { titleAr: null } })
    })
})
