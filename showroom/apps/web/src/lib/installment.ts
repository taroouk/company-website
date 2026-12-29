/** Equal monthly payment on a reducing balance, in whole pounds. */
export function monthlyPayment(
  amount: number,
  annualRatePercent: number,
  months: number,
): number {
  const rate = annualRatePercent / 100 / 12;
  const payment = rate
    ? (amount * rate) / (1 - (1 + rate) ** -months)
    : amount / months;
  return Math.round(payment);
}
