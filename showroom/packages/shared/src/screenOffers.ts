import { z } from "zod";

const short = z.string().trim().min(1).max(60);
const long = z.string().trim().min(1).max(160);

/** What the finance and offers sections of a dealership's screens show. */
export const screenOffersSchema = z.object({
  downPaymentPercent: z.number().int().min(0).max(100),
  months: z.number().int().min(1).max(120),
  plans: z
    .array(
      z.object({
        nameAr: short,
        nameEn: short,
        termsAr: long,
        termsEn: long,
        /** On the reducing balance. Without it the calculator skips the plan. */
        annualRatePercent: z.number().min(0).max(100).nullable().default(null),
      }),
    )
    .max(3),
  offer: z
    .object({
      tagAr: short,
      tagEn: short,
      titleAr: long,
      titleEn: long,
      termsAr: long,
      termsEn: long,
    })
    .nullable(),
});
export type ScreenOffers = z.infer<typeof screenOffersSchema>;
