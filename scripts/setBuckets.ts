import { Listing } from "../models/listing.model";
import { getBedroomBucket, getPriceBucket, getAreaBucket } from "../utils/bucketCalcMethods";
import { connectDB, disconnectDB } from "../db/db";

const syncAllBuckets = async () => {
    try {
        console.log("Starting bucket synchronization...");
        await connectDB();

        const cursor = Listing.find({}, { price: 1, bedrooms: 1, area: 1 }).cursor();
        let bulkOps = [];
        let count = 0;

        for await (const doc of cursor) {
            bulkOps.push({
                updateOne: {
                    filter: { _id: doc._id },
                    update: {
                        $set: {
                            priceBucket: getPriceBucket(doc.price),
                            bedroomBucket: getBedroomBucket(doc.bedrooms),
                            areaBucket: getAreaBucket(doc.area)
                        }
                    }
                }
            });

            count++;

            if (bulkOps.length === 1000) {
                console.log(`Updating batch... (${count} records processed)`);
                await Listing.bulkWrite(bulkOps);
                bulkOps = [];
            }
        }

        if (bulkOps.length > 0) {
            console.log(`Updating remaining ${bulkOps.length} records...`);
            await Listing.bulkWrite(bulkOps);
        }

        console.log(`Success: Finished updating all ${count} records.`);
    } catch (error) {
        console.error("Migration failed:", error);
    } finally {
        await disconnectDB();
    }
};

syncAllBuckets();