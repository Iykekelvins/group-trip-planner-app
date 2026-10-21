// Kobo as people read naira in messages: "₦83,333.34", or "₦100" when there are no kobo.
// (Amounts sent to the payment provider use koboToDecimal instead: "83333.34".)
const format = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", minimumFractionDigits: 0, maximumFractionDigits: 2 });

export const nairaText = (kobo: number): string => format.format(kobo / 100);
