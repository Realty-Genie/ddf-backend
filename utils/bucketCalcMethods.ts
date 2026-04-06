export const getPriceBucket = (price: number | null | undefined): string => {
  if (!price) return "unknown";

  if (price < 200000) return "0-200k";
  if (price < 500000) return "200k-500k";
  if (price < 1000000) return "500k-1M";
  if (price < 2000000) return "1M-2M";
  return "2M+";
};

export const getBedroomBucket = (beds: number | null | undefined): string => {
  if (!beds || beds <= 1) return "1";
  if (beds === 2) return "2";
  if (beds === 3) return "3";
  return "4+";
};

export const getAreaBucket = (area: number | null | undefined): string => {
  if (!area) return "unknown";
  if (area < 500) return "0-500";
  if (area < 1000) return "500-1000";
  if (area < 2000) return "1000-2000";
  if (area < 4000) return "2000-4000";
  return "4000+";
};

