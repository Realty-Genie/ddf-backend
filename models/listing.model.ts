import mongoose from "mongoose";

const listingSchema = new mongoose.Schema(
  {
    listingKey: {
      type: String,
      required: true,
      unique: true,
      index: true
    },
    listingId: String,

    price: {
      type: Number,
      index: true
    },

    title: String,
    description: String,

    address: String,
    city: {
      type: String,
      index: true
    },
    province: String,
    postalCode: String,

    location: {
      type: {
        type: String,
        enum: ["Point"],
        default: "Point"
      },
      coordinates: {
        type: [Number],
        index: "2dsphere"
      }
    },

    propertyType: {
      type: String,
      index: true
    },
    bedrooms: {
      type: Number,
      index: true
    },
    bathrooms: Number,
    parking: Number,
    yearBuilt: Number,
    area: Number,

    status: {
      type: String,
      index: true
    },

    images: [String],

    modificationTimestamp: {
      type: Date,
      index: true
    },

    syncedAt: {
      type: Date,
      index: true
    },
    priceBucket: {
      type: String,
      index: true
    },
    bedroomBucket: {
      type: String,
      index: true
    },
    areaBucket: {
      type: String,
      index: true
    }
  },
  {
    timestamps: true
  }
);

listingSchema.index({ price: 1, city: 1 });
listingSchema.index({ city: 1, bedrooms: 1 });
listingSchema.index({ status: 1, price: 1 });
listingSchema.index({ city: 1, price: 1, bedrooms: 1 });
listingSchema.index({ status: 1, city: 1, bedroomBucket: 1, price: 1 });
listingSchema.index({
  title: "text",
  description: "text",
});

export const Listing = mongoose.model("Listing", listingSchema);