import type { ScreenOffers } from "@showroom/shared";

/**
 * Sample figures from the reference mockups, with made-up rates. Shown under
 * a "sample data" label until the dealership saves its own. Never real prices.
 */
export const demoOffers: ScreenOffers = {
  downPaymentPercent: 35,
  months: 60,
  plans: [
    {
      nameAr: "عرض بنك مصر",
      nameEn: "Banque Misr offer",
      termsAr: "بدون تأمين",
      termsEn: "no insurance",
      annualRatePercent: 14,
    },
    {
      nameAr: "عرض تكنو فاينانس",
      nameEn: "Techno Finance offer",
      termsAr: "مقدم 25%",
      termsEn: "25% down",
      annualRatePercent: 13,
    },
    {
      nameAr: "عرض البنك الأهلي",
      nameEn: "NBE offer",
      termsAr: "فائدة 12%",
      termsEn: "12% interest",
      annualRatePercent: 12,
    },
  ],
  offer: {
    tagAr: "عرض محدود",
    tagEn: "Limited offer",
    titleAr: "عرض الصيف الحصري: 0% مصاريف إدارية على سيارات SUV",
    titleEn: "Exclusive summer offer: 0% admin fees on SUVs",
    termsAr: "تسليم فوري لـ BMW X5 و Range Rover مع ترخيص مجاني",
    termsEn: "Immediate BMW X5 and Range Rover delivery with free licensing",
  },
};
