import {z} from 'zod';
export const passwordBackupSchema=z.object({v:z.literal(1),kdf:z.literal('PBKDF2-SHA256'),iterations:z.literal(600000),salt:z.string().regex(/^[A-Za-z0-9+/]{22}==$/),iv:z.string().regex(/^[A-Za-z0-9+/]{16}$/),ciphertext:z.string().regex(/^[A-Za-z0-9+/]{79}=$/)}).strict();
export const passwordBackupChangeSchema=z.object({previous:passwordBackupSchema,next:passwordBackupSchema}).strict();
