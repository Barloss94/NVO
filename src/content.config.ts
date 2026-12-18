import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';
const projects = defineCollection({loader:glob({pattern:'**/*.md',base:'./src/content/projects'}),schema:z.object({title:z.string(),summary:z.string(),sector:z.enum(['bouw-infra','mobiliteit-evenementen']),services:z.array(z.string()),region:z.string().optional(),year:z.number().int().optional(),image:z.string().optional(),imageAlt:z.string().optional(),approved:z.boolean().default(false),featured:z.boolean().default(false),demo:z.boolean().default(false)})});
export const collections={projects};
