import { smartRequest } from "../utils/apiClient";
import { getLastSync, mapToSchema, updateLastSync } from "./initIngestion.service";
import { Listing } from "../models/listing.model";

export class SyncService {
    static BASE_URL = "https://ddfapi.realtor.ca/odata/v1";
    static isSyncing = false;

    static async runIncrementalSync() {
        if (this.isSyncing) {
            console.log("Sync already in progress. Skipping...");
            return;
        }

        const lastSync = await getLastSync();
        if (!lastSync) {
            throw new Error("No last sync found, run initial sync first");
        }

        this.isSyncing = true;
        console.log("Starting Incremental Sync...");

        let syncOverallSuccess = true;

        try {
            const lastSyncTime = lastSync.getTime();
            let maxTs = lastSyncTime;
            let maxTimestamp = lastSync.toISOString();
            const DestinationId = process.env.DESTINATION_ID;

            const changedKeysSet = new Set<string>();

            //1: Fetch ONLY changed keys from the replication API
            let url: string | undefined;
            if (DestinationId) {
                url = `${this.BASE_URL}/Property/PropertyReplication(DestinationId=${DestinationId})?$filter=ModificationTimestamp gt ${lastSync.toISOString()}`;
            } else {
                url = `${this.BASE_URL}/Property/PropertyReplication()?$filter=ModificationTimestamp gt ${lastSync.toISOString()}`;
            }

            while (url) {
                let res;

                for (let attempt = 1; attempt <= 3; attempt++) {
                    try {
                        res = await smartRequest(url);
                        if (!res.ok) {
                            throw new Error(`Status ${res.status}`);
                        }
                        break;
                    } catch (err) {
                        console.log(`Retry ${attempt}/3 failed:`, err);

                        if (attempt === 3) {
                            throw new Error("Replication API failed after retries");
                        }

                        await new Promise(r => setTimeout(r, 1000 * attempt));
                    }
                }
                if (!res) {
                    throw new Error("Replication API failed after 3 retries");
                }
                const json = (await res.json()) as any;
                const data = json.value || [];

                for (const r of data) {
                    if (r.ListingKey) {
                        changedKeysSet.add(r.ListingKey);
                    }
                    if (r.ModificationTimestamp) {
                        const ts = new Date(r.ModificationTimestamp).getTime();
                        if (ts > maxTs) {
                            maxTs = ts;
                            maxTimestamp = r.ModificationTimestamp;
                        }
                    }
                }

                url = json["@odata.nextLink"];
                await new Promise(resolve => setTimeout(resolve, 150));
            }

            const changedKeys = Array.from(changedKeysSet);
            console.log(`Found ${changedKeys.length} unique changed listings.`);

            // 2: Batch Property Updates (only for unique changedKeys)
            const chunkSize = 20;
            for (let i = 0; i < changedKeys.length; i += chunkSize) {
                const chunk = changedKeys.slice(i, i + chunkSize);
                const filter = chunk.map(k => `ListingKey eq '${k}'`).join(" or ");

                const $select = [
                    "ListingKey", "ListingId", "ListPrice", "PublicRemarks",
                    "UnparsedAddress", "City", "StateOrProvince", "PostalCode",
                    "Latitude", "Longitude", "PropertySubType",
                    "BedroomsTotal", "BathroomsTotalInteger", "ParkingTotal",
                    "YearBuilt", "LivingArea", "StandardStatus", "ModificationTimestamp", "Media"
                ].join(",");

                const res = await smartRequest(`${this.BASE_URL}/Property?$filter=${filter}&$select=${$select}`);
                if (!res.ok) {
                    const errorBody = await res.text();
                    console.error(`Property Fetch API failed for chunk ${i}: ${res.status} - ${errorBody}`);
                    syncOverallSuccess = false;
                    continue; // Skip chunk on error, but continue sync attempt (without updating state at the end)
                }
                const json = (await res.json()) as any;
                const data = json.value || [];

                const bulkOps = data.map((r: any) => ({
                    updateOne: {
                        filter: { listingKey: r.ListingKey },
                        update: { $set: mapToSchema(r) },
                        upsert: true,
                    },
                }));

                if (bulkOps.length > 0) {
                    await Listing.bulkWrite(bulkOps, { ordered: false });
                }

                await new Promise(resolve => setTimeout(resolve, 150));
            }

            // Phase 3: Update Sync State (only if no errors occurred)
            if (syncOverallSuccess && maxTs > lastSyncTime) {
                await updateLastSync(maxTimestamp);
            } else if (!syncOverallSuccess) {
                console.warn("Sync encountered errors. lastSync timestamp was NOT updated to allow for retry.");
            }

            console.log(`Incremental Sync ${syncOverallSuccess ? "Complete" : "Finished with errors"}. Updated approx ${changedKeys.length} listings.`);
        } finally {
            this.isSyncing = false;
        }
    }

    static async runCleanup() {
        if (this.isSyncing) {
            console.log("Sync/Cleanup already in progress. Skipping cleanup...");
            return;
        }

        this.isSyncing = true;
        console.log("Starting Full Cleanup Job (Replication vs DB)...");

        try {
            const activeListingKeys = new Set<string>();
            let url: string | undefined = `${this.BASE_URL}/Property/PropertyReplication()`;

            // 1: Fetch ALL currently active keys from replication
            while (url) {
                const res = await smartRequest(url);
                if (!res.ok) {
                    throw new Error(`Cleanup Replication API failed: ${res.status}`);
                }
                const json = (await res.json()) as any;
                const data = json.value || [];

                for (const r of data) {
                    if (r.ListingKey) {
                        activeListingKeys.add(r.ListingKey);
                    }
                }

                url = json["@odata.nextLink"];
                await new Promise(resolve => setTimeout(resolve, 150));
            }

            console.log(`Found ${activeListingKeys.size} active listings in API.`);

            if (activeListingKeys.size === 0) {
                throw new Error("API returned 0 active listings. Aborting cleanup to prevent accidental database wipe-out.");
            }

            // 2: Stream database and delete missing keys in batches
            const cursor = Listing.find({}, { listingKey: 1 }).cursor();
            const bulkDeletes: any[] = [];
            let scanned = 0;
            let deleted = 0;

            for await (const doc of cursor) {
                if (!activeListingKeys.has(doc.listingKey)) {
                    bulkDeletes.push({
                        deleteOne: {
                            filter: { listingKey: doc.listingKey }
                        }
                    });
                    deleted++;
                }

                if (bulkDeletes.length === 1000) {
                    await Listing.bulkWrite(bulkDeletes, { ordered: false });
                    bulkDeletes.length = 0;
                }
                scanned++;
            }

            if (bulkDeletes.length > 0) {
                await Listing.bulkWrite(bulkDeletes, { ordered: false });
            }

            console.log(`Cleanup Complete. Scanned: ${scanned}, Deleted: ${deleted}.`);
        } finally {
            this.isSyncing = false;
        }
    }
}