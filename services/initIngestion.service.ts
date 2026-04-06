import { Listing } from "../models/listing.model";
import { SyncState } from "../models/syncState.model";
import { smartRequest } from "../utils/apiClient";
import { getAreaBucket, getBedroomBucket, getPriceBucket } from "../utils/bucketCalcMethods";

const BASE_URL = "https://ddfapi.realtor.ca/odata/v1";
const SYNC_KEY = "property_sync";
const CHECKPOINT_EVERY = 500;

export const mapToSchema = (r: any) => {
  const hasCoords =
    r.Latitude !== null &&
    r.Longitude !== null &&
    r.Latitude !== undefined &&
    r.Longitude !== undefined;

  const location = hasCoords
    ? {
      type: "Point" as const,
      coordinates: [r.Longitude, r.Latitude],
    }
    : null;

  return {
    listingKey: r.ListingKey,

    listingId: r.ListingId,
    price: r.ListPrice,

    priceBucket: getPriceBucket(r.ListPrice),

    title: r.PropertySubType || "Property",
    description: r.PublicRemarks,

    address: r.UnparsedAddress,
    city: r.City?.toLowerCase(),
    province: r.StateOrProvince,
    postalCode: r.PostalCode,

    location,

    propertyType: r.PropertySubType || "Property",

    bedrooms: r.BedroomsTotal ?? 0,
    bathrooms: r.BathroomsTotalInteger ?? 0,
    bedroomBucket: getBedroomBucket(r.BedroomsTotal),
    parking: r.ParkingTotal ?? 0,
    yearBuilt: r.YearBuilt,
    area: r.LivingArea,
    areaBucket: getAreaBucket(r.LivingArea),

    status: r.StandardStatus,

    images: r.Media
      ?.sort((a: any, b: any) => (a.Order || 0) - (b.Order || 0))
      .slice(0, 10)
      .map((m: any) => m.MediaURL) || [],

    modificationTimestamp: r.ModificationTimestamp
      ? new Date(r.ModificationTimestamp)
      : new Date(),

    syncedAt: new Date(),
  };
};

export const updateLastSync = async (timestamp: string) => {
  await SyncState.updateOne(
    { key: SYNC_KEY },
    { lastSync: new Date(timestamp) },
    { upsert: true }
  );
  console.log(`lastSync updated to: ${timestamp}`);
};

export const getLastSync = async (): Promise<Date | null> => {
  const state = await SyncState.findOne({ key: SYNC_KEY });
  return state?.lastSync ?? null;
};

export const runInitialIngest = async () => {
  console.log("Starting initial ingestion...");

  const $select = [
    "ListingKey", "ListingId", "ListPrice", "PublicRemarks",
    "UnparsedAddress", "City", "StateOrProvince", "PostalCode",
    "Latitude", "Longitude", "PropertySubType",
    "BedroomsTotal", "BathroomsTotalInteger", "ParkingTotal",
    "YearBuilt", "LivingArea", "StandardStatus",
    "ModificationTimestamp", "Media",
  ].join(",");

  let url: string | undefined =
    `${BASE_URL}/Property?$select=${$select}&$top=100`;

  let total = 0;
  let maxTimestamp: string | null = null;

  try {
    while (url) {
      const response = await smartRequest(url);

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`DDF API fetch failed: ${response.status} - ${errorText}`);
      }

      const res = (await response.json()) as any;
      const data: any[] = res.value;

      if (!data || data.length === 0) {
        console.log("No more listings found.");
        break;
      }

      const validData = data.filter((r: any) => r.ListingKey);

      if (data.length !== validData.length) {
        console.warn(`Skipped ${data.length - validData.length} records with missing ListingKey`);
      }

      for (const record of validData) {
        if (record.ModificationTimestamp) {
          const ts = new Date(record.ModificationTimestamp).getTime();
          if (!maxTimestamp || ts > new Date(maxTimestamp).getTime()) {
            maxTimestamp = record.ModificationTimestamp;
          }
        }
      }

      const bulkOps = validData.map((record: any) => ({
        updateOne: {
          filter: { listingKey: record.ListingKey },
          update: { $set: mapToSchema(record) },
          upsert: true,
        },
      }));

      if (bulkOps.length > 0) {
        await Listing.bulkWrite(bulkOps, { ordered: false });
      }

      total += validData.length;
      console.log({ batch: validData.length, total, lastTimestamp: maxTimestamp });

      if (total % CHECKPOINT_EVERY === 0 && maxTimestamp) {
        await updateLastSync(maxTimestamp);
      }

      url = res["@odata.nextLink"];

      await new Promise(r => setTimeout(r, 150));
    }

    if (maxTimestamp) {
      await updateLastSync(maxTimestamp);
    }

    console.log(`Initial ingestion complete. Total listings: ${total}`);
  } catch (error) {
    console.error("Error during ingestion:", error);
    throw error;
  }
};