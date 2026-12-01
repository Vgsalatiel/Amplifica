import { z } from 'zod';

export const MAX_COMMENT_LENGTH = 500;
/** Quantas avaliações a consulta de números pode trazer de uma vez (uma página de resenhas ou do feed). */
export const MAX_ENGAGEMENT_IDS = 50;

export const createCommentSchema = z.object({
  body: z
    .string('Escreva o comentário.')
    .trim()
    .min(1, 'Escreva o comentário.')
    .max(
      MAX_COMMENT_LENGTH,
      `O comentário pode ter até ${MAX_COMMENT_LENGTH} caracteres.`,
    ),
});

/** `?ids=a,b,c`: os identificadores das avaliações que a tela está mostrando. */
export const engagementQuerySchema = z.object({
  ids: z
    .string('Informe as avaliações.')
    .transform((value) => value.split(',').filter(Boolean))
    .pipe(
      z
        .array(z.uuid('Identificador inválido.'))
        .min(1, 'Informe as avaliações.')
        .max(MAX_ENGAGEMENT_IDS, `Até ${MAX_ENGAGEMENT_IDS} avaliações por vez.`),
    ),
});

export type CreateCommentDto = z.infer<typeof createCommentSchema>;
export type EngagementQuery = z.infer<typeof engagementQuerySchema>;
